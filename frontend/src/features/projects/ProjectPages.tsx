import { useContext, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { ProjectList } from './ProjectList'
import { ProjectForm } from './ProjectForm'
import { ProjectDetail } from './ProjectDetail'
import type { Project } from './types'
import { CreationRecoveryContext } from './creation-recovery-context'

export function ProjectsPage() {
  const { t } = useTranslation('projects')
  const { state } = useLocation()
  return <div className="project-page"><header className="workspace-heading"><div><h1>{t('title')}</h1><p className="account-lead">{t('description')}</p></div><Button asChild><Link to="/app/projects/new"><Plus aria-hidden="true" />{t('add')}</Link></Button></header>{(state as { deleted?: boolean } | null)?.deleted && <p role="status" className="save-success">{t('deleted')}</p>}<ProjectList /></div>
}
export function NewProjectPage() {
  const { t } = useTranslation('projects')
  return <div className="project-editor"><header className="project-heading"><p className="eyebrow">{t('privateDraft')}</p><h1>{t('add')}</h1><p className="project-hint">{t('formIntro')}</p></header><ProjectForm /></div>
}
export function SavedProjectPage({ edit = false }: { edit?: boolean }) {
  const { id } = useParams()
  const [attempt, setAttempt] = useState(0)
  return <LoadProject key={`${id}:${attempt}:${edit}`} id={id!} edit={edit} onRetry={() => setAttempt(value => value + 1)} />
}
function LoadProject({ id, edit, onRetry }: { id: string; edit: boolean; onRetry: () => void }) {
  const { t } = useTranslation('projects')
  const creationRecovery = useContext(CreationRecoveryContext)
  const [recovered] = useState(() => edit && creationRecovery?.draft?.project.id === id ? creationRecovery.draft : null)
  const [project, setProject] = useState<Project | null>(recovered?.project ?? null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (recovered) return
    let active = true
    void api<Project>(`/me/projects/${encodeURIComponent(id)}`).then(value => { if (active) setProject(value) }, error => { if (active) setError(error instanceof ApiError ? error.code : 'service_unavailable') })
    return () => { active = false }
  }, [id, recovered])
  if (error) return <div className="account-status"><h1>{t(error === 'project_not_found' ? 'notFound' : 'loadFailed')}</h1><p role="alert">{t(error === 'project_not_found' ? 'errors.project_not_found' : 'errors.load')}</p><div className="form-actions">{error !== 'project_not_found' && <Button variant="outline" onClick={onRetry}>{t('retry')}</Button>}<Link to="/app/projects">{t('back')}</Link></div></div>
  if (!project) return <p role="status">{t('loading')}</p>
  if (edit) return <div className="project-editor"><header className="project-heading"><p className="eyebrow">{t('privateDraft')}</p><h1>{t('editTitle')}</h1><p className="project-hint">{t('formIntro')}</p></header><ProjectForm project={project} recoveredValues={recovered?.values} /></div>
  return <ProjectDetail project={project} />
}
