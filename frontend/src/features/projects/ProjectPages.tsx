import { useContext, useEffect, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import { ProjectList } from './ProjectList'
import { ProjectForm } from './ProjectForm'
import { ProjectDetail } from './ProjectDetail'
import { ProjectDialog } from './ProjectDialog'
import { SessionRecovery } from './SessionRecovery'
import type { Project, ProjectValues } from './types'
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
  const { user } = useAuth()
  const [attempt, setAttempt] = useState(0)
  return user && <LoadProject key={`${user.id}:${id}:${attempt}:${edit}`} id={id!} ownerId={user.id} edit={edit} onRetry={() => setAttempt(value => value + 1)} />
}
function LoadProject({ id, ownerId, edit, onRetry }: { id: string; ownerId: string; edit: boolean; onRetry: () => void }) {
  const { t } = useTranslation('projects')
  const creationRecovery = useContext(CreationRecoveryContext)
  const [recovered] = useState(() => edit && creationRecovery?.draft?.ownerId === ownerId && creationRecovery.draft.project.id === id ? creationRecovery.draft : null)
  const [project, setProject] = useState<Project | null>(null)
  const [error, setError] = useState('')
  const [check, setCheck] = useState(0)
  useEffect(() => {
    let active = true
    void api<Project>(`/me/projects/${encodeURIComponent(id)}`, { expectedOwnerId: ownerId, redirectOnUnauthorized: false }).then(value => {
      // Keep the original version so concurrent edits still produce a conflict.
      if (active) setProject(recovered?.project ?? value)
    }, error => { if (active) setError(error instanceof ApiError ? error.code : 'service_unavailable') })
    return () => { active = false }
  }, [id, ownerId, recovered, check])
  if (!project) return <PendingProject error={error} draft={recovered?.values} onRetry={() => { setError(''); setCheck(value => value + 1) }} onReset={onRetry} />
  if (edit) return <div className="project-editor"><header className="project-heading"><p className="eyebrow">{t('privateDraft')}</p><h1>{t('editTitle')}</h1><p className="project-hint">{t('formIntro')}</p></header><ProjectForm project={project} recoveredValues={recovered?.values} /></div>
  return <ProjectDetail project={project} />
}

function PendingProject({ error, draft, onRetry, onReset }: { error: string; draft?: ProjectValues; onRetry: () => void; onReset: () => void }) {
  const { t } = useTranslation('projects')
  const [recovery, setRecovery] = useState(false)
  const hasDraft = Boolean(draft)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => hasDraft && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload(event => { if (hasDraft) { event.preventDefault(); event.returnValue = '' } })
  useEffect(() => {
    function beforeLogout(event: Event) {
      if (hasDraft && !window.confirm(t('creation.logout'))) event.preventDefault()
    }
    window.addEventListener('autopeer:before-logout', beforeLogout)
    return () => window.removeEventListener('autopeer:before-logout', beforeLogout)
  }, [hasDraft, t])
  const signIn = error === 'account_changed' || error === 'unauthenticated'
  return <>
    {!error ? <p role="status">{t('loading')}</p> : <div className="account-status">
      <h1>{t(error === 'project_not_found' ? 'notFound' : 'loadFailed')}</h1>
      <p role="alert">{t(signIn ? error === 'account_changed' ? 'detailSession.accountChanged' : 'detailSession.ended' : error === 'project_not_found' ? 'errors.project_not_found' : 'errors.load')}</p>
      {hasDraft && <p>{t('detailSession.draftHeld')}</p>}
      {error === 'project_not_found' && draft && <div className="project-notice"><p>{t('detailSession.draftCopy')}</p>{(['title', 'summary', 'personal_contribution', 'personal_role'] as const).map(field => <div className="account-field" key={field}><label htmlFor={`draft-copy-${field}`}>{t(`fields.${field}`)}</label><textarea id={`draft-copy-${field}`} readOnly value={draft[field]} rows={field === 'summary' || field === 'personal_contribution' ? 4 : 1} /></div>)}<p>{t('fields.kind')}: {draft.kind ? t(`kinds.${draft.kind}`) : t('unspecified')}</p><p>{t('fields.start_month')}: {draft.start_month ?? t('unspecified')}</p><p>{t('fields.end_month')}: {draft.end_month ?? t('unspecified')}</p>{draft.ongoing && <p>{t('fields.ongoing')}</p>}</div>}
      <div className="form-actions">{signIn ? <Button variant="outline" onClick={() => setRecovery(true)}>{t('session.action')}</Button> : error !== 'project_not_found' && <Button variant="outline" onClick={hasDraft ? onRetry : onReset}>{t('retry')}</Button>}<Link to="/app/projects">{t('back')}</Link></div>
    </div>}
    {recovery && <SessionRecovery description={t(error === 'account_changed' ? 'detailSession.accountChanged' : 'detailSession.ended')} showLanguageSwitcher onClose={() => setRecovery(false)} onRecovered={onRetry} />}
    {blocker.state === 'blocked' && <ProjectDialog title={t('creation.leaveTitle')} onCancel={() => blocker.reset()}><p>{t('creation.leave')}</p><div className="form-actions"><Button variant="outline" data-dialog-cancel onClick={() => blocker.reset()}>{t('discard.stay')}</Button><Button className="project-destructive" onClick={() => blocker.proceed()}>{t('creation.leaveAction')}</Button></div></ProjectDialog>}
  </>
}
