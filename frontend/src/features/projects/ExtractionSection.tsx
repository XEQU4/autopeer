import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import { SessionRecovery } from './SessionRecovery'
import { SkillReviewSection } from './SkillReviewSection'
import { mergeExtractionRuns } from './extraction-history'
import type { ExtractionConfig, ExtractionPage, ExtractionRun } from './extraction-types'
import type { Project } from './types'
import './extraction.css'

export function ExtractionSection({ project }: { project: Project }) {
  const { user } = useAuth()
  const ownerId = user?.id
  const { t, i18n } = useTranslation('extraction')
  const navigate = useNavigate()
  const [config, setConfig] = useState<ExtractionConfig | null>(null)
  const [runs, setRuns] = useState<ExtractionRun[]>([])
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [creating, setCreating] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [remoteConsent, setRemoteConsent] = useState(false)
  const [historyIssue, setHistoryIssue] = useState<'account_changed' | 'unauthenticated' | null>(null)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const unconfirmedRef = useRef(false)
  const blockedHistory = useRef(false)
  const sessionEpoch = useRef(0)
  const busy = useRef(false)
  const mounted = useRef(true)
  const reads = useRef({ lifetime: 0, refresh: 0, more: 0, page: 0 })
  const unresolvedRequest = useRef<{ request_id: string; project_version: number; output_language: string; remote_consent: boolean } | null>(null)
  const markUnconfirmed = useCallback((value: boolean) => {
    unconfirmedRef.current = value
    setUnconfirmed(value)
  }, [])
  const lockHistory = useCallback((code: 'account_changed' | 'unauthenticated') => {
    blockedHistory.current = true
    ++sessionEpoch.current
    if (unresolvedRequest.current) markUnconfirmed(true)
    setHistoryIssue(code)
    setLoadError(false)
  }, [markUnconfirmed])
  const processing = runs.some(run => run.status === 'processing')
  const incomplete = !project.summary.trim() || !project.personal_contribution.trim()
  const fixtureMismatch = config?.provider === 'fixture' && config.demo_project && Object.entries(config.demo_project).some(([key, value]) => project[key as keyof Project] !== value)
  const fetchState = useCallback(() => {
    if (!ownerId || blockedHistory.current) return Promise.resolve()
    const scope = reads.current
    const lifetime = scope.lifetime
    const session = sessionEpoch.current
    const request = ++scope.refresh
    const page = ++scope.page
    const current = () => mounted.current && scope.lifetime === lifetime && scope.refresh === request
    // Each history response must be checked even if the configuration request
    // has already failed and caused Promise.all to settle.
    const history = (path: string) => api<ExtractionPage>(path, { expectedOwnerId: ownerId, redirectOnUnauthorized: false }).catch(failure => {
      const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
      if (mounted.current && scope.lifetime === lifetime && session === sessionEpoch.current && (code === 'account_changed' || code === 'unauthenticated')) {
        lockHistory(code)
      }
      throw failure
    })
    return Promise.all([
        api<ExtractionConfig>('/me/extraction-config', { redirectOnUnauthorized: false }),
        history(`/me/projects/${project.id}/extractions`),
        history(`/me/projects/${project.id}/extractions?status=succeeded&limit=1`),
      ]).then(([settings, result, successful]) => {
      if (!current() || blockedHistory.current || session !== sessionEpoch.current) return
      if (result.items.some(run => run.request_id === unresolvedRequest.current?.request_id)) {
        unresolvedRequest.current = null
        markUnconfirmed(false)
        setError('')
      }
      setConfig(settings)
      setRuns(current => mergeExtractionRuns(current, mergeExtractionRuns(result.items, successful.items)))
      if (scope.page === page) setNextOffset(result.next_offset)
      setLoaded(true); setLoadError(false)
    }, failure => {
      if (!mounted.current || scope.lifetime !== lifetime || session !== sessionEpoch.current) return
      const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
      if (code === 'account_changed' || code === 'unauthenticated') {
        lockHistory(code)
      } else if (current() && !blockedHistory.current) setLoadError(true)
    })
  }, [project.id, ownerId, lockHistory, markUnconfirmed])
  useEffect(() => {
    const scope = reads.current
    ++scope.lifetime
    mounted.current = true
    void fetchState()
    return () => { mounted.current = false; ++scope.lifetime; ++scope.refresh; ++scope.more }
  }, [fetchState])
  useEffect(() => {
    if (!processing || !ownerId || historyIssue) return
    const session = sessionEpoch.current
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions`, { expectedOwnerId: ownerId, redirectOnUnauthorized: false })
        if (active && !blockedHistory.current && session === sessionEpoch.current) {
          setRuns(current => mergeExtractionRuns(current, result.items))
          setLoadError(false)
        }
      } catch (failure) {
        if (active && session === sessionEpoch.current) {
          const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
          if (code === 'account_changed' || code === 'unauthenticated') {
            lockHistory(code)
          } else if (!blockedHistory.current) setLoadError(true)
        }
      }
      if (active && !blockedHistory.current) timer = setTimeout(() => void poll(), 2000)
    }
    timer = setTimeout(() => void poll(), 1500)
    return () => { active = false; clearTimeout(timer) }
  }, [processing, project.id, ownerId, historyIssue, lockHistory])

  async function start() {
    if (!ownerId || busy.current || blockedHistory.current || processing || historyIssue || !config || !config.supported || incomplete || fixtureMismatch || (config.provider === 'gemini' && !remoteConsent)) return
    const lifetime = reads.current.lifetime
    const session = sessionEpoch.current
    const current = () => mounted.current && reads.current.lifetime === lifetime
    busy.current = true; setPending(true); setError('')
    const wasUnconfirmed = unconfirmedRef.current
    const body = unresolvedRequest.current ?? { request_id: crypto.randomUUID(), project_version: project.version, output_language: i18n.resolvedLanguage === 'ru' ? 'ru' : 'en', remote_consent: config.provider === 'gemini' && remoteConsent }
    unresolvedRequest.current = body
    try {
      const result = await api<ExtractionRun>(`/me/projects/${project.id}/extractions`, {
        method: 'POST', body, expectedOwnerId: ownerId, redirectOnUnauthorized: false,
        // Backend inference is capped at 300s; leave room for DB/proxy round trips.
        timeoutMs: 350000,
      })
      if (!current() || blockedHistory.current || session !== sessionEpoch.current) return
      unresolvedRequest.current = null
      markUnconfirmed(false)
      setRemoteConsent(false)
      setRuns(current => mergeExtractionRuns(current, [result]))
    } catch (error) {
      if (!current()) return
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      if (code === 'unauthenticated' || code === 'account_changed') {
        // A first guarded rejection did not create a run. A rejection of a
        // retry cannot resolve an earlier request whose outcome is unknown.
        if (!wasUnconfirmed && unresolvedRequest.current === body) {
          unresolvedRequest.current = null
          markUnconfirmed(false)
        }
        // A late rejection from an older session must not relock a recovered one.
        if (!blockedHistory.current && session === sessionEpoch.current) lockHistory(code)
        return
      }
      if (blockedHistory.current || session !== sessionEpoch.current) return
      setError(code)
      markUnconfirmed(code === 'service_unavailable')
      if (code !== 'service_unavailable') unresolvedRequest.current = null
    } finally { if (current()) { busy.current = false; setPending(false) } }
  }
  async function createDemo() {
    if (busy.current || historyIssue || !config?.demo_project || !user) return
    busy.current = true; setCreating(true); setError('')
    try {
      const saved = await api<Project>('/me/projects', { method: 'POST', body: config.demo_project, redirectOnUnauthorized: false, expectedOwnerId: user.id })
      navigate(`/app/projects/${saved.id}`)
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setError(code)
      if (code === 'unauthenticated' || code === 'account_changed') setRecovery(true)
    } finally { busy.current = false; if (mounted.current) setCreating(false) }
  }
  async function loadMore() {
    if (nextOffset === null || loadingMore || !ownerId || historyIssue) return
    const scope = reads.current
    const lifetime = scope.lifetime
    const session = sessionEpoch.current
    const request = ++scope.more
    const page = ++scope.page
    const current = () => mounted.current && scope.lifetime === lifetime && scope.more === request
    setLoadingMore(true)
    try {
      const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions?offset=${nextOffset}`, { expectedOwnerId: ownerId, redirectOnUnauthorized: false })
      if (!current() || blockedHistory.current || session !== sessionEpoch.current) return
      setRuns(current => mergeExtractionRuns(current, result.items))
      if (scope.page === page) setNextOffset(result.next_offset)
    } catch (failure) {
      if (mounted.current && scope.lifetime === lifetime && session === sessionEpoch.current) {
        const code = failure instanceof ApiError ? failure.code : 'service_unavailable'
        if (code === 'account_changed' || code === 'unauthenticated') {
          lockHistory(code)
        } else if (current() && !blockedHistory.current) setLoadError(true)
      }
    }
    finally { if (current()) setLoadingMore(false) }
  }
  return <section className="extraction-section" aria-labelledby="extraction-heading">
    <header className="extraction-heading"><h2 id="extraction-heading">{t('title')}</h2></header>
    {loadError && <div className="project-notice"><p role="alert">{t('errors.load')}</p><Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button></div>}
    {!loaded && !loadError && !historyIssue && <p role="status">{t('loading')}</p>}
      {unconfirmed && <p role="status" className="project-hint">{t('outcomeUnconfirmed')}</p>}
      {(pending || processing) && <p role="status">{t('processing')}</p>}
      {error && <div role="alert" className="project-notice"><p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>
        {(error === 'unauthenticated' || error === 'account_changed') && <Button variant="outline" onClick={() => setRecovery(true)}>{t('signIn')}</Button>}
        {['project_conflict', 'idempotency_conflict'].includes(error) && <Button variant="outline" onClick={() => window.location.reload()}>{t('refreshProject')}</Button>}
        {error === 'service_unavailable' && <Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button>}
      </div>}

    <SkillReviewSection project={project} runs={runs} analysisReady={loaded && !loadError && !historyIssue} sessionIssue={historyIssue} sessionBlocked={blockedHistory} sessionEpoch={sessionEpoch} onSessionIssue={lockHistory} onSessionRecovery={() => setRecovery(true)} analysisControl={<details className="extraction-snapshot analysis-controls" open={!runs.length || undefined}><summary>{t('controls')}</summary>{config && <div className="extraction-controls">
      <p className={config.provider === 'ollama' ? 'project-hint' : 'extraction-disclosure'}>{t(config.provider === 'fixture' ? 'fixture' : config.provider === 'ollama' ? 'local' : 'remoteDisclosure')}</p>
      {config.configuration_error && <p role="alert" className="field-error">{t(`errors.${config.configuration_error}`, { defaultValue: t('errors.request_failed') })}</p>}
      {config.provider === 'gemini' && <label className="extraction-consent"><input type="checkbox" checked={remoteConsent} onChange={event => setRemoteConsent(event.target.checked)} />{t('remoteConsent')}</label>}
      {incomplete && <p>{t('incomplete')}</p>}
      {fixtureMismatch && <p>{t('fixtureMismatch')}</p>}
      <p className="project-hint">{error === 'service_unavailable' ? t('retryLanguage') : t('outputLanguage', { language: t(`languages.${i18n.resolvedLanguage === 'ru' ? 'ru' : 'en'}`) })}</p>
      <div className="form-actions">
        <Button disabled={pending || processing || creating || Boolean(historyIssue) || incomplete || Boolean(fixtureMismatch) || !config.supported || (config.provider === 'gemini' && !remoteConsent)} onClick={() => void start()}>{t(pending || processing ? 'processingAction' : unconfirmed || error === 'service_unavailable' ? 'retryRequest' : runs.length ? runs[0].status === 'failed' ? 'retry' : 'rerun' : 'suggest')}</Button>
        <Link to={`/app/projects/${project.id}/edit`}>{t('editProject')}</Link>
        {fixtureMismatch && <Button variant="outline" disabled={pending || creating} onClick={() => void createDemo()}>{t(creating ? 'creatingDemo' : 'createDemo')}</Button>}
      </div>

    </div>}</details>} historyControl={nextOffset !== null && <Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{t(loadingMore ? 'loading' : 'older')}</Button>} />
    {recovery && <SessionRecovery description={historyIssue ? t(`historySession.${historyIssue}`) : error === 'account_changed' ? t('errors.account_changed') : undefined} onClose={() => setRecovery(false)} onRecovered={() => {
      setError(''); ++sessionEpoch.current; blockedHistory.current = false; setHistoryIssue(null); void fetchState()
    }} />}
  </section>
}
