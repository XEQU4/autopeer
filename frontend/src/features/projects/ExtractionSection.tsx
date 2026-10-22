import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { SessionRecovery } from './SessionRecovery'
import { SkillReviewSection } from './SkillReviewSection'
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
  const unresolvedRequest = useRef<{ request_id: string; project_version: number; output_language: string } | null>(null)
  const processing = runs.some(run => run.status === 'processing')
  const incomplete = !project.summary.trim() || !project.personal_contribution.trim()
  const fixtureMismatch = config?.provider === 'fixture' && config.demo_project && Object.entries(config.demo_project).some(([key, value]) => project[key as keyof Project] !== value)
  const fetchState = useCallback(() => {
    return Promise.all([
        api<ExtractionConfig>('/me/extraction-config'),
        api<ExtractionPage>(`/me/projects/${project.id}/extractions`),
        api<ExtractionPage>(`/me/projects/${project.id}/extractions?status=succeeded&limit=1`),
      ]).then(([settings, result, successful]) => {
      if (!mounted.current) return
      if (result.items.some(run => run.request_id === unresolvedRequest.current?.request_id)) {
        unresolvedRequest.current = null
        setError('')
      }
      setConfig(settings); setRuns([...result.items, ...successful.items.filter(run => !result.items.some(item => item.id === run.id))]); setNextOffset(result.next_offset)
      setLoaded(true); setLoadError(false)
    }, () => { if (mounted.current) setLoadError(true) })
  }, [project.id])
  useEffect(() => {
    mounted.current = true
    void fetchState()
    return () => { mounted.current = false }
  }, [fetchState])
  useEffect(() => {
    if (!processing) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions`)
        if (active) {
          setRuns(current => [...result.items, ...current.filter(run => !result.items.some(item => item.id === run.id))])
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
    busy.current = true; setPending(true); setError('')
    const body = unresolvedRequest.current ?? { request_id: crypto.randomUUID(), project_version: project.version, output_language: i18n.resolvedLanguage === 'ru' ? 'ru' : 'en' }
    unresolvedRequest.current = body
    try {
      const result = await api<ExtractionRun>(`/me/projects/${project.id}/extractions`, {
        method: 'POST', body, redirectOnUnauthorized: false,
        // Backend inference is capped at 300s; leave room for DB/proxy round trips.
        timeoutMs: 350000,
      })
      unresolvedRequest.current = null
      if (mounted.current) setRuns(current => [result, ...current.filter(run => run.id !== result.id)])
    } catch (error) {
      if (!mounted.current) return
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setError(code)
      if (code !== 'service_unavailable') unresolvedRequest.current = null
      if (code === 'unauthenticated') setRecovery(true)
    } finally { busy.current = false; if (mounted.current) setPending(false) }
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
    setLoadingMore(true)
    try {
      const result = await api<ExtractionPage>(`/me/projects/${project.id}/extractions?offset=${nextOffset}`)
      setRuns(current => [...current, ...result.items.filter(run => !current.some(item => item.id === run.id))])
      setNextOffset(result.next_offset)
    } catch { setLoadError(true) }
    finally { setLoadingMore(false) }
  }
  return <section className="extraction-section" aria-labelledby="extraction-heading">
    <header className="extraction-heading"><h2 id="extraction-heading">{t('title')}</h2><p>{t('intro')}</p></header>
    {loadError && <div className="project-notice"><p role="alert">{t('errors.load')}</p><Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button></div>}
    {!loaded && !loadError && <p role="status">{t('loading')}</p>}
    {config && <div className="extraction-controls">
      <p className={config.provider === 'fixture' ? 'extraction-disclosure' : 'project-hint'}>{t(config.provider === 'fixture' ? 'fixture' : config.provider === 'ollama' ? 'local' : 'errors.unsupported_provider')}</p>
      {incomplete && <p>{t('incomplete')}</p>}
      {fixtureMismatch && <p>{t('fixtureMismatch')}</p>}
      <p className="project-hint">{error === 'service_unavailable' ? t('retryLanguage') : t('outputLanguage', { language: t(`languages.${i18n.resolvedLanguage === 'ru' ? 'ru' : 'en'}`) })}</p>
      <div className="form-actions">
        <Button disabled={pending || processing || creating || incomplete || Boolean(fixtureMismatch) || !config.supported} onClick={() => void start()}>{t(pending || processing ? 'processingAction' : error === 'service_unavailable' ? 'retryRequest' : runs.length ? runs[0].status === 'failed' ? 'retry' : 'rerun' : 'suggest')}</Button>
        <Link to={`/app/projects/${project.id}/edit`}>{t('editProject')}</Link>
        {fixtureMismatch && <Button variant="outline" disabled={pending || creating} onClick={() => void createDemo()}>{t(creating ? 'creatingDemo' : 'createDemo')}</Button>}
      </div>
      {(pending || processing) && <p role="status">{t('processing')}</p>}
      {error && <div role="alert" className="project-notice"><p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>
        {error === 'unauthenticated' && <Button variant="outline" onClick={() => setRecovery(true)}>{t('signIn')}</Button>}
        {['project_conflict', 'idempotency_conflict'].includes(error) && <Button variant="outline" onClick={() => window.location.reload()}>{t('refreshProject')}</Button>}
        {error === 'service_unavailable' && <Button variant="outline" onClick={() => void fetchState()}>{t('checkStatus')}</Button>}
      </div>}
    </div>}
    <SkillReviewSection project={project} runs={runs} historyControl={nextOffset !== null && <Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{t(loadingMore ? 'loading' : 'older')}</Button>} />
    {recovery && <SessionRecovery onClose={() => setRecovery(false)} onRecovered={() => setError('')} />}
  </section>
}
