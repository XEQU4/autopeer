import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Clock3, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { ExtractionResult } from './ExtractionResult'
import { SessionRecovery } from './SessionRecovery'
import { SkillReviewEditor } from './SkillReviewEditor'
import { savedDate, type Project } from './types'
import type { ExtractionRun, Suggestion } from './extraction-types'
import type { ReviewAction, ReviewPage, ReviewTarget, ReviewValues, SkillReview } from './review-types'
import './review.css'

export function SkillReviewSection({ project, runs, historyControl }: { project: Project; runs: ExtractionRun[]; historyControl: ReactNode }) {
  const { t, i18n } = useTranslation(['review', 'extraction', 'projects'])
  const [data, setData] = useState<ReviewPage | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState<{ skill: string; decision: SkillReview['decision'] } | null>(null)
  const [pending, setPending] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [editor, setEditor] = useState<{ target: ReviewTarget; action: ReviewAction } | null>(null)
  const busy = useRef(false)
  const status = useRef<HTMLParagraphElement>(null)
  const lastRequest = useRef<{ signature: string; request_id: string } | null>(null)
  const mounted = useRef(true)
  const load = useCallback(() => {
    return api<ReviewPage>(`/me/projects/${project.id}/skill-reviews`, { redirectOnUnauthorized: false }).then(result => {
      if (mounted.current) setData(result)
    }, failure => {
      if (mounted.current) {
        const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
        setError(code)
        if (code === 'unauthenticated') setRecovery(true)
      }
    })
  }, [project.id])
  useEffect(() => {
    mounted.current = true
    void load()
    return () => { mounted.current = false }
  }, [load, runs])

  async function act(action: ReviewAction, target: ReviewTarget, values?: ReviewValues) {
    if (busy.current) return false
    busy.current = true; setPending(true); setError(''); setMessage(null)
    const payload = { action, project_version: project.version, expected_revision: target.review?.revision ?? 0,
      ...(target.review ? { review_id: target.review.id } : target.suggestion ? { suggestion_id: target.suggestion.id } : {}), ...values }
    const signature = JSON.stringify(payload)
    if (lastRequest.current?.signature !== signature) lastRequest.current = { signature, request_id: crypto.randomUUID() }
    try {
      const saved = await api<SkillReview>(`/me/projects/${project.id}/skill-reviews`, {
        method: 'POST', body: { ...payload, request_id: lastRequest.current.request_id }, redirectOnUnauthorized: false,
      })
      if (!mounted.current) return true
      lastRequest.current = null
      setData(current => ({ items: [...(current?.items ?? []).filter(item => item.id !== saved.id), saved],
        suggestion_reviews: { ...current?.suggestion_reviews, ...(target.suggestion ? { [target.suggestion.id]: saved.id } : {}) } }))
      setMessage({ skill: saved.canonical_skill, decision: saved.decision })
      await load()
      if (!editor) status.current?.focus()
      return true
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
      setError(code)
      if (code === 'unauthenticated') setRecovery(true)
      return false
    } finally { busy.current = false; if (mounted.current) setPending(false) }
  }
  function edit(action: ReviewAction, target: ReviewTarget) {
    setError(''); setMessage(null); setEditor({ action, target })
  }
  const errorView = error && <div className="project-notice" role="alert"><p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>
    {error === 'unauthenticated' ? <Button type="button" variant="outline" onClick={() => setRecovery(true)}>{t('signIn')}</Button> : <Button type="button" variant="outline" onClick={() => void load()}>{t('reloadDecisions')}</Button>}
  </div>
  const latest = runs.find(run => run.status === 'succeeded')
  const earlier = runs.filter(run => run.id !== latest?.id && run.id !== runs[0]?.id)
  const reviews = data?.items ?? []
  const confirmed = reviews.filter(item => item.decision === 'confirmed')
  const rejected = reviews.filter(item => item.decision === 'rejected' || item.decision === 'removed')
  const visiblePending = new Set(latest?.suggestions.map(suggestion => data?.suggestion_reviews[suggestion.id]))
  const restored = reviews.filter(item => item.decision === 'pending' && !visiblePending.has(item.id))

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
      <header><h4>{review.canonical_skill}</h4><p className="project-hint">{t(`extraction:categories.${review.category}`)}</p></header>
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
    if (review) return <p className="review-existing" key={suggestion.id}>{suggestion.canonical_skill} — {t(`decisions.${review.decision}`)}{review.canonical_skill !== suggestion.canonical_skill && ` → ${review.canonical_skill}`}</p>
    return <article className="suggestion-card" key={suggestion.id}>
      <header><h4>{suggestion.canonical_skill}</h4><p className="project-hint">{t(`extraction:categories.${suggestion.category}`)}</p></header>
      <p className="extraction-status"><Clock3 aria-hidden="true" />{t('decisions.pending')}</p>
      <p className="project-hint">{t('suggestedOrigin')} · {t('sourceVersion', { version: run.project_version })}</p>
      <p className="project-authored">{suggestion.usage_context}</p><div><p className="suggestion-source-label">{t('extraction:source')}</p><blockquote>{suggestion.source_excerpt}</blockquote></div>
      <p className="project-hint">{suggestion.confidence_note}</p>
      {run.stale && <p className="field-error">{t('staleSuggestion')}</p>}
      {buttons({ suggestion, run }, run.stale)}
    </article>
  }
  return <div className="skill-review">
    <p role="status" aria-live="polite" tabIndex={-1} ref={status} className="review-save-status">{message ? t('saved', { skill: message.skill, decision: t(`decisions.${message.decision}`) }) : pending ? t('saving') : ''}</p>
    {!editor && errorView}
    <section className="review-area" aria-labelledby="suggestions-heading"><header className="review-area-heading"><div><h2 id="suggestions-heading">{t('suggestions')}</h2><p>{t('intro')}</p></div><Button variant="outline" disabled={pending} onClick={() => edit('manual', {})}><Plus aria-hidden="true" />{t('add')}</Button></header>
      {!data && <p>{t('loading')}</p>}
      {data && <>
        {runs[0] && runs[0].id !== latest?.id && <ExtractionResult run={runs[0]} />}
        {latest ? <ExtractionResult run={{ ...latest, stale: latest.project_version !== project.version }} renderSuggestion={suggestionCard} /> : !runs.length && <p>{t('noAnalysis')}</p>}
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
    {editor && <SkillReviewEditor project={project} {...editor} busy={pending} error={errorView} saveStatus={status} onCancel={() => { setEditor(null); setError('') }} onSaved={() => { setEditor(null); setError('') }} onSave={values => act(editor.action, editor.target, values)} />}
    {recovery && <SessionRecovery onClose={() => setRecovery(false)} onRecovered={() => setError('')} />}
  </div>
}
