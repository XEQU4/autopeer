import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, Clock3, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '@/app/auth-context'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { ExtractionResult } from './ExtractionResult'
import { SessionRecovery } from './SessionRecovery'
import { SkillReviewEditor } from './SkillReviewEditor'
import { savedDate, type Project } from './types'
import type { ExtractionRun, Suggestion } from './extraction-types'
import type { ReviewAction, ReviewPage, ReviewTarget, ReviewValues, SkillReview } from './review-types'
import './review.css'

type ReviewProps = { project: Project; runs: ExtractionRun[]; historyControl: ReactNode; analysisControl: ReactNode; analysisReady: boolean; sessionIssue: 'account_changed' | 'unauthenticated' | null; sessionBlocked: RefObject<boolean>; sessionEpoch: RefObject<number>; onSessionIssue: (code: 'account_changed' | 'unauthenticated') => void; onSessionRecovery: () => void }
type LoadError = { code: string; afterSave: boolean }
type ReviewPayload = { action: ReviewAction; project_version: number; expected_revision: number; review_id?: string; suggestion_id?: string } & Partial<ReviewValues>
type ReviewRequest = { signature: string; request_id: string; payload: ReviewPayload; uncertain: boolean }

export function SkillReviewSection(props: ReviewProps) {
  const { user } = useAuth()
  // Private data, editors and request identities belong to exactly one context.
  return <ReviewSession key={`${user?.id ?? ''}:${props.project.id}`} {...props} />
}

function ReviewSession({ project, runs, historyControl, analysisControl, analysisReady, sessionIssue, sessionBlocked, sessionEpoch, onSessionIssue, onSessionRecovery }: ReviewProps) {
  const { t, i18n } = useTranslation(['review', 'extraction', 'projects', 'jobs'])
  const { user } = useAuth()
  const ownerId = user?.id
  const [data, setData] = useState<ReviewPage | null>(null)
  const [loadError, setLoadError] = useState<LoadError | null>(null)
  const [mutationError, setMutationError] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ skill: string; decision: SkillReview['decision'] } | null>(null)
  const [pending, setPending] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [editor, setEditor] = useState<{ target: ReviewTarget; action: ReviewAction } | null>(null)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [needsReopen, setNeedsReopen] = useState(false)
  const busy = useRef(false)
  const status = useRef<HTMLParagraphElement>(null)
  const lastRequest = useRef<ReviewRequest | null>(null)
  const requests = useRef({ mounted: false, lifetime: 0, generation: 0 })
  useEffect(() => {
    const scope = requests.current
    scope.mounted = true
    ++scope.lifetime
    return () => {
      scope.mounted = false
      ++scope.lifetime
      ++scope.generation
    }
  }, [])
  const load = useCallback(async (afterSave = false) => {
    // Only the acknowledged mutation may reconcile while controls are pending.
    // Changes to runs during a write are covered by that subsequent fresh read.
    const scope = requests.current
    if (!ownerId || !scope.mounted || sessionBlocked.current || busy.current && !afterSave) return
    const epoch = scope.lifetime
    const session = sessionEpoch.current
    const request = ++scope.generation
    const current = () => scope.mounted && !sessionBlocked.current && session === sessionEpoch.current && epoch === scope.lifetime && request === scope.generation
    setLoading(true)
    try {
      const result = await api<ReviewPage>(`/me/projects/${project.id}/skill-reviews`, { expectedOwnerId: ownerId, redirectOnUnauthorized: false })
      if (current()) {
        setData(result)
        setLoadError(null)
      }
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
      if (scope.mounted && !sessionBlocked.current && session === sessionEpoch.current && epoch === scope.lifetime && (code === 'unauthenticated' || code === 'account_changed')) {
        setLoading(false)
        onSessionIssue(code)
      } else if (current()) setLoadError(previous => ({ code, afterSave: afterSave || Boolean(previous?.afterSave) }))
    } finally {
      if (current()) setLoading(false)
    }
  }, [project.id, ownerId, sessionBlocked, sessionEpoch, onSessionIssue])
  useEffect(() => {
    // Schedule the subscription's initial read so effect setup itself doesn't
    // render loading state. Cancel a superseded setup, including StrictMode's
    // replay, before it can start a request or supersede a mutation's read.
    if (busy.current || sessionIssue) return
    const scope = requests.current
    const generation = ++scope.generation
    let active = true
    queueMicrotask(() => {
      if (active && scope.mounted && generation === scope.generation) void load()
    })
    return () => { active = false }
  }, [load, runs, project.version, sessionIssue])

  async function act(action: ReviewAction, target: ReviewTarget, values?: ReviewValues, retryOriginal = false) {
    const scope = requests.current
    if (!ownerId || !scope.mounted || busy.current || sessionBlocked.current || needsReopen) return false
    const draft: ReviewPayload = { action, project_version: project.version, expected_revision: target.review?.revision ?? 0,
      ...(target.review ? { review_id: target.review.id } : target.suggestion ? { suggestion_id: target.suggestion.id } : {}), ...values }
    const signature = JSON.stringify(draft)
    if (retryOriginal && !lastRequest.current?.uncertain) return false
    if (!retryOriginal && lastRequest.current?.uncertain && lastRequest.current.signature !== signature) {
      setMutationError('previous_save_changed')
      return false
    }
    if (!retryOriginal && lastRequest.current?.signature !== signature) {
      lastRequest.current = { signature, request_id: crypto.randomUUID(), payload: draft, uncertain: false }
    }
    const submitted = lastRequest.current!
    const epoch = scope.lifetime
    const session = sessionEpoch.current
    const current = () => scope.mounted && !sessionBlocked.current && session === sessionEpoch.current && epoch === scope.lifetime
    busy.current = true
    ++scope.generation
    setLoading(false)
    setPending(true); setMutationError(''); setMessage(null)
    setLoadError(previous => previous ? { ...previous, afterSave: false } : null)
    try {
      const saved = await api<SkillReview>(`/me/projects/${project.id}/skill-reviews`, {
        method: 'POST', body: { ...submitted.payload, request_id: submitted.request_id }, expectedOwnerId: ownerId, redirectOnUnauthorized: false,
      })
      if (!current()) {
        if (scope.mounted && epoch === scope.lifetime) { submitted.uncertain = true; setUnconfirmed(true) }
        return false
      }
      ++scope.generation
      lastRequest.current = null
      setUnconfirmed(false)
      setData(current => ({ items: [...(current?.items ?? []).filter(item => item.id !== saved.id), saved],
        suggestion_reviews: { ...current?.suggestion_reviews, ...(submitted.payload.suggestion_id ? { [submitted.payload.suggestion_id]: saved.id } : {}) } }))
      setMessage({ skill: saved.canonical_skill, decision: saved.decision })
      // The POST establishes the save even if this authoritative refresh fails.
      await load(true)
      if (!current()) { if (scope.mounted && epoch === scope.lifetime && editor) setNeedsReopen(true); return false }
      if (!editor) status.current?.focus()
      if (retryOriginal && editor) { setNeedsReopen(true); return false }
      return true
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
      if (!scope.mounted || epoch !== scope.lifetime) return false
      if (code === 'service_unavailable') { submitted.uncertain = true; setUnconfirmed(true) }
      else if (code !== 'unauthenticated' && code !== 'account_changed') { submitted.uncertain = false; setUnconfirmed(false); lastRequest.current = null }
      if (!current()) return false
      if (code === 'unauthenticated' || code === 'account_changed') onSessionIssue(code)
      else setMutationError(code)
      return false
    } finally {
      if (scope.mounted && epoch === scope.lifetime) {
        ++scope.generation
        busy.current = false
        setPending(false)
        setLoading(false)
      }
    }
  }
  function edit(action: ReviewAction, target: ReviewTarget) {
    setMessage(null); setNeedsReopen(false); setEditor({ action, target })
  }
  const errorView = <>
    {sessionIssue && <div className="project-notice" role="alert"><p className="field-error">{t(`extraction:historySession.${sessionIssue}`)}</p><Button type="button" variant="outline" onClick={onSessionRecovery}>{t('extraction:signIn')}</Button></div>}
    {unconfirmed && <div className="project-notice" role="alert"><p>{t('unconfirmed')}</p>{!sessionIssue && <Button type="button" variant="outline" disabled={pending} onClick={() => { const request = lastRequest.current; if (request) void act(request.payload.action, {}, undefined, true) }}>{t('retrySubmitted')}</Button>}</div>}
    {needsReopen && <div className="project-notice" role="status"><p>{t('savedReopen')}</p></div>}
    {loadError && <div className="project-notice" role="alert" data-review-error="load"><p className="field-error">{t(loadError.afterSave ? 'loadErrors.savedRefreshFailed' : loadError.code === 'unauthenticated' ? 'loadErrors.unauthenticated' : 'loadErrors.request_failed')}</p>
      <Button type="button" variant="outline" disabled={pending} onClick={() => loadError.code === 'unauthenticated' ? setRecovery(true) : void load()}>{t(loadError.code === 'unauthenticated' ? 'signIn' : 'reloadDecisions')}</Button>
    </div>}
    {mutationError && <div className="project-notice" role="alert" data-review-error="mutation"><p className="field-error">{t(`errors.${mutationError}`, { defaultValue: t('errors.request_failed') })}</p>
      <Button type="button" variant="outline" disabled={pending} onClick={() => mutationError === 'unauthenticated' ? setRecovery(true) : void load()}>{t(mutationError === 'unauthenticated' ? 'signIn' : 'reloadDecisions')}</Button>
    </div>}
  </>
  const latest = runs.find(run => run.status === 'succeeded')
  const earlier = runs.filter(run => run.id !== latest?.id && run.id !== runs[0]?.id)
  const reviews = data?.items ?? []
  const confirmed = reviews.filter(item => item.decision === 'confirmed')
  const rejected = reviews.filter(item => item.decision === 'rejected' || item.decision === 'removed')
  const visiblePending = new Set(latest?.suggestions.map(suggestion => data?.suggestion_reviews[suggestion.id]))
  const restored = reviews.filter(item => item.decision === 'pending' && !visiblePending.has(item.id))
  const unreviewed = latest?.suggestions.filter(item => !data?.suggestion_reviews[item.id]) ?? []
  const sourceOutdated = latest && latest.project_version !== project.version
  const awaiting = reviews.filter(item => item.decision === 'pending' && !item.needs_source_review).length + (sourceOutdated ? 0 : unreviewed.length)
  const currentConfirmed = confirmed.filter(item => !item.needs_source_review).length
  const needsSource = reviews.filter(item => ['pending', 'confirmed'].includes(item.decision) && item.needs_source_review).length + (sourceOutdated ? unreviewed.length : 0)
  const countsReady = data && analysisReady && !loading && !loadError && !pending

  function buttons(target: ReviewTarget, stale: boolean) {
    const decision = target.review?.decision ?? 'pending'
    return <div className="form-actions review-actions">
      {decision === 'pending' && <Button disabled={pending || stale} onClick={() => void act('confirm', target)}><Check aria-hidden="true" />{t('confirm')}</Button>}
      {['pending', 'confirmed'].includes(decision) && <>
        {stale && target.review ? <Button variant="outline" disabled={pending} onClick={() => edit('revalidate', target)}>{t('reviewSource')}</Button> : <Button variant="outline" disabled={pending || stale} onClick={() => edit('edit', target)}><Pencil aria-hidden="true" />{t('edit')}</Button>}
        <Button variant="outline" disabled={pending} onClick={() => void act(decision === 'pending' ? 'reject' : 'remove', target)}><Trash2 aria-hidden="true" />{t('remove')}</Button>
      </>}
      {['rejected', 'removed'].includes(decision) && <Button variant="outline" disabled={pending} onClick={() => void act('restore', target)}><RotateCcw aria-hidden="true" />{t('restore')}</Button>}
    </div>
  }
  function reviewCard(review: SkillReview) {
    const target = { review, run: review.original_run ?? undefined }
    return <article className="suggestion-card review-card" key={review.id} id={`review-${review.id}`}>
      <header><h3>{review.canonical_skill}</h3><p className="project-hint">{t(`extraction:categories.${review.category}`)}</p></header>
      <p className={review.decision === 'confirmed' ? 'extraction-status review-confirmed' : 'extraction-status'}>{review.decision === 'confirmed' ? <Check aria-hidden="true" /> : <Clock3 aria-hidden="true" />}{t(`decisions.${review.decision}`)}</p>
      <p className="project-hint">{t(review.origin === 'manual' ? 'manualOrigin' : review.personal_use ? 'correctedOrigin' : 'aiOrigin')} · {t('selfReported')}</p>
      {review.original_run?.provider === 'fixture' && <p className="extraction-disclosure">{t('extraction:fixture')}</p>}
      {review.usage_context !== review.personal_use && <p className="project-authored">{review.usage_context}</p>}
      <div><p className="suggestion-source-label">{t(review.personal_use ? 'authoredSource' : 'extraction:source')}</p><blockquote>{review.personal_use ?? review.original_suggestion?.source_excerpt}</blockquote></div>
      <p className="project-hint">{t('sourceVersion', { version: review.source_version })} · {savedDate(review.reviewed_at, i18n.resolvedLanguage ?? 'en')}</p>
      {review.needs_source_review && <div className="extraction-stale"><p>{t('needsSourceReview')}</p><p>{t('staleClaimHelp')}</p></div>}
      {buttons(target, review.needs_source_review)}
      <details className="extraction-snapshot"><summary>{t('provenance')}</summary>
        {review.original_run && <><p>{t('originalAnalysis', { skill: review.original_suggestion?.canonical_skill, version: review.original_run.project_version })}</p>
          <p className="project-authored">{review.original_suggestion?.usage_context}</p><blockquote>{review.original_suggestion?.source_excerpt}</blockquote>
          <p className="project-hint">{review.original_run.provider} · {review.original_run.model ?? review.original_run.requested_model} · {review.original_run.prompt_version}</p></>}
        <p className="project-authored">{review.source_snapshot.personal_contribution}</p>
        {review.previous_sources.map((source, index) => <div key={index}><p>{t('sourceVersion', { version: source.source_version })}</p><p className="project-authored">{source.source_snapshot.personal_contribution}</p><p className="project-authored">{source.personal_use}</p></div>)}
      </details>
    </article>
  }
  function suggestionCard(suggestion: Suggestion, run: ExtractionRun) {
    const review = reviews.find(item => item.id === data?.suggestion_reviews[suggestion.id])
    if (review) return null
    return <article className="suggestion-card" key={suggestion.id}>
      <header><h3>{suggestion.canonical_skill}</h3><p className="project-hint">{t(`extraction:categories.${suggestion.category}`)}</p></header>
      <p className="extraction-status"><Clock3 aria-hidden="true" />{t('decisions.pending')}</p>
      <p className="project-hint">{t('suggestedOrigin')} · {t('sourceVersion', { version: run.project_version })}</p>
      {run.provider === 'fixture' && <p className="extraction-disclosure">{t('extraction:fixture')}</p>}
      <p className="project-authored">{suggestion.usage_context}</p><div><p className="suggestion-source-label">{t('extraction:source')}</p><blockquote>{suggestion.source_excerpt}</blockquote></div>
      <p className="project-hint">{suggestion.confidence_note}</p>
      {run.stale && <p className="field-error">{t('staleSuggestion')}</p>}
      {buttons({ suggestion, run }, run.stale)}
    </article>
  }
  return <div className="skill-review" aria-busy={loading || pending}>
    <section className="review-overview" aria-labelledby="review-overview-heading">
      <div><h2 id="review-overview-heading">{t('overview.title')}</h2>
        {countsReady ? <dl className="review-counts">
          <div><dt>{t('overview.awaiting')}</dt><dd>{new Intl.NumberFormat(i18n.resolvedLanguage).format(awaiting)}</dd></div>
          <div><dt>{t('overview.current')}</dt><dd>{new Intl.NumberFormat(i18n.resolvedLanguage).format(currentConfirmed)}</dd></div>
          <div><dt>{t('needsSourceReview')}</dt><dd>{new Intl.NumberFormat(i18n.resolvedLanguage).format(needsSource)}</dd></div>
        </dl> : <p className="project-hint">{t(loadError || !analysisReady ? 'overview.unavailable' : 'loading')}</p>}
      </div>
      <div className="review-next"><Button asChild><Link to="/app/jobs">{t('jobs:compareAction')}</Link></Button><p className="project-hint">{t('overview.matching')}</p></div>
    </section>
    <p role="status" aria-live="polite" tabIndex={-1} ref={status} className="review-save-status">{message ? t('saved', { skill: message.skill, decision: t(`decisions.${message.decision}`) }) : pending ? t('saving') : ''}</p>
    {!editor && errorView}
    <div hidden={Boolean(sessionIssue)}>
    {analysisControl}
    <section className="review-area" aria-labelledby="suggestions-heading"><header className="review-area-heading"><div><h2 id="suggestions-heading">{t('suggestions')}</h2><p>{t('intro')}</p></div><Button variant="outline" disabled={pending} onClick={() => edit('manual', {})}><Plus aria-hidden="true" />{t('add')}</Button></header>
      {loading && !data && <p role="status">{t('loading')}</p>}
      {data && <>
        {runs[0] && runs[0].id !== latest?.id && <ExtractionResult run={runs[0]} />}
        {latest ? <ExtractionResult compact run={{ ...latest, stale: latest.project_version !== project.version }} renderSuggestion={suggestionCard} /> : analysisReady && !runs.length && <p>{t('noAnalysis')}</p>}
        {countsReady && !unreviewed.length && !reviews.some(item => item.decision === 'pending') && <p className="project-hint">{t('overview.noPending')}</p>}
        <div className="suggestion-list">{[...restored, ...reviews.filter(item => item.decision === 'pending' && visiblePending.has(item.id))].map(reviewCard)}</div>
      </>}
    </section>
    <section className="review-area" aria-labelledby="confirmed-heading"><h2 id="confirmed-heading">{t('confirmed')}</h2><p>{t('confirmedHelp')}</p>
      {data && (confirmed.length ? <div className="suggestion-list">{confirmed.map(reviewCard)}</div> : <p className="project-hint">{t('noConfirmed')}</p>)}
    </section>
    {rejected.length > 0 && <details className="extraction-snapshot review-area"><summary>{t('removed')}</summary><p>{t('restoreHelp')}</p><div className="suggestion-list">{rejected.map(reviewCard)}</div></details>}
    <details className="extraction-snapshot review-area review-history"><summary>{t('history')}</summary><p>{t('historyHelp')}</p>
      {earlier.length ? earlier.map(run => <details className="extraction-snapshot" key={run.id}><summary>{savedDate(run.created_at, i18n.resolvedLanguage ?? 'en')} · {t('sourceVersion', { version: run.project_version })}</summary><ExtractionResult run={{ ...run, stale: run.project_version !== project.version }} historical /></details>) : <p>{t('noHistory')}</p>}
      {historyControl}
    </details>
    </div>
    {editor && <SkillReviewEditor project={project} {...editor} busy={pending} blocked={Boolean(sessionIssue) || needsReopen} error={errorView} saveStatus={status} onCancel={() => { setNeedsReopen(false); setEditor(null) }} onSaved={() => setEditor(null)} onSave={values => act(editor.action, editor.target, values)} />}
    {recovery && <SessionRecovery onClose={() => setRecovery(false)} onRecovered={() => {
      setMutationError(previous => previous === 'unauthenticated' ? 'retry_after_sign_in' : previous)
      void load()
    }} />}
  </div>
}
