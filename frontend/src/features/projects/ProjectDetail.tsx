import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import { savedDate, type Project } from './types'
import { ProjectDialog } from './ProjectDialog'
import { SessionRecovery } from './SessionRecovery'
import { ExtractionSection } from './ExtractionSection'

export function ProjectDetail({ project }: { project: Project }) {
  const { t, i18n } = useTranslation(['projects', 'jobs'])
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const jobReturn = (location.state as { jobReturn?: string } | null)?.jobReturn
  const returnPath = typeof jobReturn === 'string' && /^\/app\/jobs\/[a-z0-9-]+(?:\?|$)/.test(jobReturn) ? jobReturn : null
  const [confirm, setConfirm] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [outcomeUnknown, setOutcomeUnknown] = useState(false)
  const [recovered, setRecovered] = useState(false)
  const busy = useRef(false)
  const lifetime = useRef(0)
  useEffect(() => {
    lifetime.current += 1
    return () => { lifetime.current += 1 }
  }, [])
  const language = i18n.resolvedLanguage ?? 'en'
  const month = (value: string) => new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01T00:00:00Z`))
  async function remove() {
    if (busy.current || !user) return
    const generation = lifetime.current
    const current = () => lifetime.current === generation
    busy.current = true; setPending(true); setError(''); setRecovered(false)
    try {
      await api(`/me/projects/${project.id}`, { method: 'DELETE', expectedOwnerId: user.id, redirectOnUnauthorized: false })
      if (!current()) return
      navigate('/app/projects', { replace: true, state: { deleted: true } })
    } catch (error) {
      if (!current()) return
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setError(code)
      if (code === 'service_unavailable') setOutcomeUnknown(true)
      if (code === 'unauthenticated' || code === 'account_changed') setRecovery(true)
    } finally { if (current()) { busy.current = false; setPending(false) } }
  }
  return <div className="project-page">
    <div className="form-actions"><Link className="project-text-link" to="/app/projects">{t('back')}</Link>
      {returnPath && <Link className="project-text-link" to={returnPath}>{t('jobs:backToComparison')}</Link>}
    </div>
    <header className="project-detail-heading"><div className="project-meta"><span>{t('privateDraft')}</span>{project.kind && <span>{t(`kinds.${project.kind}`)}</span>}</div><h1>{project.title}</h1><p className="project-hint">{t('lastSaved', { date: savedDate(project.updated_at, language) })}</p>
      <div className="form-actions project-detail-actions"><Button asChild><Link to={`/app/projects/${project.id}/edit`}><Pencil aria-hidden="true" />{t('edit')}</Link></Button><button type="button" className="project-text-link project-delete" onClick={() => { setError(''); setConfirm(true) }}><Trash2 aria-hidden="true" />{t('delete.action')}</button></div>
      {(location.state as { savedVersion?: number } | null)?.savedVersion === project.version && <p role="status" className="save-success"><Check aria-hidden="true" />{t('saved')}</p>}
    </header>
    <div className="project-source-grid">
    <section className="project-detail-section project-personal"><h2>{t('fields.personal_contribution')}</h2><dl className="project-personal-role"><dt>{t('fields.personal_role')}</dt><dd>{project.personal_role || t('notAdded')}</dd></dl><p className="project-authored">{project.personal_contribution || t('notAdded')}</p></section>
    <section className="project-detail-section"><h2>{t('projectDescription')}</h2><p className="project-authored">{project.summary || t('notAdded')}</p></section>
    </div>
    {(project.start_month || project.end_month || project.ongoing) && <dl className="project-facts"><div><dt>{t('period')}</dt><dd>{project.start_month ? month(project.start_month) : t('unspecified')} — {project.ongoing ? t('fields.ongoing') : project.end_month ? month(project.end_month) : t('unspecified')}</dd></div></dl>}
    <ExtractionSection key={project.id} project={project} />
    {confirm && <ProjectDialog title={t('delete.title', { title: project.title })} busy={pending} onCancel={() => setConfirm(false)}><p>{t('delete.description')}</p>
      {outcomeUnknown && <p role="status">{t('delete.outcomeUnknown')}</p>}
      {recovered && <p role="status">{t('delete.recovered')}</p>}
      {error && error !== 'service_unavailable' && <div role="alert"><p className="field-error">{t(error === 'account_changed' ? 'delete.accountChanged' : error === 'unauthenticated' ? 'delete.sessionEnded' : `errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>{(error === 'unauthenticated' || error === 'account_changed') && <Button variant="outline" onClick={() => setRecovery(true)}>{t('session.action')}</Button>}</div>}
      <div className="form-actions"><Button variant="outline" data-dialog-cancel disabled={pending} onClick={() => setConfirm(false)}>{t('cancel')}</Button><Button className="project-destructive" disabled={pending} onClick={() => void remove()}>{t(pending ? 'delete.pending' : 'delete.action')}</Button></div>
    </ProjectDialog>}
    {recovery && <SessionRecovery description={t(error === 'account_changed' ? 'delete.accountChanged' : 'delete.sessionEnded')} onClose={() => setRecovery(false)} onRecovered={() => { setError(''); setRecovered(true) }} />}
  </div>
}
