import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { SessionRecovery } from './SessionRecovery'
import { SkillReviewSection } from './SkillReviewSection'
import { mergeExtractionRuns } from './extraction-history'
import type { ExtractionConfig, ExtractionPage, ExtractionRun } from './extraction-types'
import type { Project } from './types'
import './extraction.css'

export function ExtractionSection({ project }: { project: Project }) {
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
  const busy = useRef(false)
  const mounted = useRef(true)
  const reads = useRef({ lifetime: 0, refresh: 0, more: 0, page: 0 })
  const unresolvedRequest = useRef<{ request_id: string; project_version: number; output_language: string } | null>(null)
  const processing = runs.some(run => run.status === 'processing')
  const incomplete = !project.summary.trim() || !project.personal_contribution.trim()
  const fixtureMismatch = config?.provider === 'fixture' && config.demo_project && Object.entries(config.demo_project).some(([key, value]) => project[key as keyof Project] !== value)
  const fetchState = useCallback(() => {
    const scope = reads.current
    const lifetime = scope.lifetime
    const request = ++scope.refresh
    const page = ++scope.page
    const current = () => mounted.current && scope.lifetime === lifetime && scope.refresh === request
    return Promise.all([
        api<ExtractionConfig>('/me/extraction-config'),
        api<ExtractionPage>(`/me/projects/${project.id}/extractions`),
        api<ExtractionPage>(`/me/projects/${project.id}/extractions?status=succeeded&limit=1`),
      ]).then(([settings, result, successful]) => {
      if (!current()) return
      if (result.items.some(run => run.request_id === unresolvedRequest.current?.request_id)) {
        unresolvedRequest.current = null
        setError('')
      }
      setConfig(settings)
      setRuns(current => mergeExtractionRuns(current, mergeExtractionRuns(result.items, successful.items)))
      if (scope.page === page) setNextOffset(result.next_offset)
      setLoaded(true); setLoadError(false)
    }, () => { if (current()) setLoadError(true) })
  }, [project.id])
  useEffect(() => {
    const scope = reads.current
    ++scope.lifetime
    mounted.current = true
    void fetchState()
    return () => { mounted.current = false; ++scope.lifetime; ++scope.refresh; ++scope.more }
  }, [fetchState])
  useEffect(() => {
    if (!processing) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions`)
        if (active) {
          setRuns(current => mergeExtractionRuns(current, result.items))
          setLoadError(false)
        }
      } catch { if (active) setLoadError(true) }
      if (active) timer = setTimeout(() => void poll(), 2000)
    }
    timer = setTimeout(() => void poll(), 1500)
    return () => { active = false; clearTimeout(timer) }
  }, [processing, project.id])

  async function start() {
    if (busy.current || processing || !config || incomplete || fixtureMismatch) return
    const lifetime = reads.current.lifetime
    const current = () => mounted.current && reads.current.lifetime === lifetime
    busy.current = true; setPending(true); setError('')
    const body = unresolvedRequest.current ?? { request_id: crypto.randomUUID(), project_version: project.version, output_language: i18n.resolvedLanguage === 'ru' ? 'ru' : 'en' }
    unresolvedRequest.current = body
    try {
      const result = await api<ExtractionRun>(`/me/projects/${project.id}/extractions`, {
        method: 'POST', body, redirectOnUnauthorized: false,
        // Backend inference is capped at 300s; leave room for DB/proxy round trips.
        timeoutMs: 350000,
      })
      if (!current()) return
      unresolvedRequest.current = null
      setRuns(current => mergeExtractionRuns(current, [result]))
    } catch (error) {
      if (!current()) return
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setError(code)
      if (code !== 'service_unavailable') unresolvedRequest.current = null
      if (code === 'unauthenticated') setRecovery(true)
    } finally { if (current()) { busy.current = false; setPending(false) } }
  }
  async function createDemo() {
    if (busy.current || !config?.demo_project) return
    busy.current = true; setCreating(true); setError('')
    try {
      const saved = await api<Project>('/me/projects', { method: 'POST', body: config.demo_project, redirectOnUnauthorized: false })
      navigate(`/app/projects/${saved.id}`)
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setError(code)
      if (code === 'unauthenticated') setRecovery(true)
    } finally { busy.current = false; if (mounted.current) setCreating(false) }
  }
  async function loadMore() {
    if (nextOffset === null || loadingMore) return
    const scope = reads.current
    const lifetime = scope.lifetime
    const request = ++scope.more
    const page = ++scope.page
    const current = () => mounted.current && scope.lifetime === lifetime && scope.more === request
    setLoadingMore(true)
    try {
      const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions?offset=${nextOffset}`)
      if (!current()) return
      setRuns(current => mergeExtractionRuns(current, result.items))
      if (scope.page === page) setNextOffset(result.next_offset)
    } catch { if (current()) setLoadError(true) }
    finally { if (current()) setLoadingMore(false) }
  }
  return <section className="extraction-section" aria-labelledby="extraction-heading">
    <header className="extraction-heading"><h2 id="extraction-heading">{t('title')}</h2></header>
    {loadError && <div className="project-notice"><p role="alert">{t('errors.load')}</p><Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button></div>}
    {!loaded && !loadError && <p role="status">{t('loading')}</p>}
      {(pending || processing) && <p role="status">{t('processing')}</p>}
      {error && <div role="alert" className="project-notice"><p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>
        {error === 'unauthenticated' && <Button variant="outline" onClick={() => setRecovery(true)}>{t('signIn')}</Button>}
        {['project_conflict', 'idempotency_conflict'].includes(error) && <Button variant="outline" onClick={() => window.location.reload()}>{t('refreshProject')}</Button>}
        {error === 'service_unavailable' && <Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button>}
      </div>}

    <SkillReviewSection project={project} runs={runs} analysisReady={loaded && !loadError} analysisControl={<details className="extraction-snapshot analysis-controls" open={!runs.length || undefined}><summary>{t('controls')}</summary>{config && <div className="extraction-controls">
      <p className={config.provider === 'fixture' ? 'extraction-disclosure' : 'project-hint'}>{t(config.provider === 'fixture' ? 'fixture' : config.provider === 'ollama' ? 'local' : 'errors.unsupported_provider')}</p>
      {incomplete && <p>{t('incomplete')}</p>}
      {fixtureMismatch && <p>{t('fixtureMismatch')}</p>}
      <p className="project-hint">{error === 'service_unavailable' ? t('retryLanguage') : t('outputLanguage', { language: t(`languages.${i18n.resolvedLanguage === 'ru' ? 'ru' : 'en'}`) })}</p>
      <div className="form-actions">
        <Button disabled={pending || processing || creating || incomplete || Boolean(fixtureMismatch) || !config.supported} onClick={() => void start()}>{t(pending || processing ? 'processingAction' : error === 'service_unavailable' ? 'retryRequest' : runs.length ? runs[0].status === 'failed' ? 'retry' : 'rerun' : 'suggest')}</Button>
        <Link to={`/app/projects/${project.id}/edit`}>{t('editProject')}</Link>
        {fixtureMismatch && <Button variant="outline" disabled={pending || creating} onClick={() => void createDemo()}>{t(creating ? 'creatingDemo' : 'createDemo')}</Button>}
      </div>

    </div>}</details>} historyControl={nextOffset !== null && <Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{t(loadingMore ? 'loading' : 'older')}</Button>} />
    {recovery && <SessionRecovery onClose={() => setRecovery(false)} onRecovered={() => setError('')} />}
  </section>
}
