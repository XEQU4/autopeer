import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { ProjectList } from '@/features/projects/ProjectList'
import { api, ApiError } from '@/lib/api'
import type { Profile } from '@/features/profile/types'

export function WorkspacePage() {
  const { user } = useAuth()
  const { t } = useTranslation(['account', 'projects'])
  const ownerId = user?.id
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ ownerId: string; profile?: Profile; error?: string } | null>(null)
  const generation = useRef(0)
  const lockedOwner = useRef<string | null>(null)
  const [changedOwner, setChangedOwner] = useState<string | null>(null)
  useEffect(() => {
    if (!ownerId) return
    const requestOwner = ownerId
    let active = true
    function load() {
      if (lockedOwner.current === requestOwner) return
      const request = ++generation.current
      setResult({ ownerId: requestOwner })
      void api<Profile>('/me/profile', { expectedOwnerId: requestOwner, redirectOnUnauthorized: false }).then(profile => {
        if (active && lockedOwner.current !== requestOwner && request === generation.current) setResult({ ownerId: requestOwner, profile })
      }, failure => {
        if (!active) return
        const error = failure instanceof ApiError ? failure.code : 'service_unavailable'
        if (error === 'account_changed') {
          lockedOwner.current = requestOwner
          ++generation.current
          setChangedOwner(requestOwner)
          setResult({ ownerId: requestOwner, error })
        } else if (request === generation.current && lockedOwner.current !== requestOwner) setResult({ ownerId: requestOwner, error })
      })
    }
    function visible() { if (document.visibilityState === 'visible') load() }
    load()
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', visible)
    return () => { active = false; window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visible) }
  }, [ownerId, attempt])
  const accountChanged = Boolean(ownerId && changedOwner === ownerId)
  const profile = !accountChanged && result?.ownerId === ownerId ? result?.profile : undefined
  const error = accountChanged ? 'account_changed' : result?.ownerId === ownerId ? result?.error : undefined
  return <div className="workspace">
    <header className="workspace-heading">
      <div><p className="eyebrow">{t('workspace.title')}</p>
        <h1>{profile ? t('workspace.greeting', { name: profile.display_name }) : t('workspace.title')}</h1>
        <p className="account-lead">{t('workspace.description')}</p></div>
      <Button asChild><Link to="/app/projects/new"><Plus aria-hidden="true" />{t('projects:add')}</Link></Button>
    </header>
    <div className="workspace-layout">
      <section className="workspace-projects" aria-labelledby="projects-heading">
        <header className="workspace-section-heading"><h2 id="projects-heading">{t('workspace.projects')}</h2><p>{t('workspace.projectsHint')}</p></header>
        <ProjectList recent />
      </section>
      <aside className="workspace-sidebar" aria-label={t('workspace.sidebar')}>
        <section className="workspace-panel" aria-labelledby="preferences-heading">
          <h2 id="preferences-heading">{t('workspace.preferences')}</h2>
          {error === 'account_changed' ? <div role="alert"><p>{t('workspace.accountChanged')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('workspace.reload')}</Button></div> : error === 'unauthenticated' ? <div role="alert"><p>{t('workspace.sessionEnded')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('workspace.reload')}</Button></div> : error ? <div role="alert"><p>{t('workspace.profileLoadError')}</p><Button variant="outline" onClick={() => setAttempt(value => value + 1)}>{t('session.retry')}</Button></div> : !profile ? <p role="status">{t('workspace.profileLoading')}</p> : <>
            <ul className="workspace-roles">{profile.target_roles.map(role => <li key={role}>{t(`roles.${role}`)}</li>)}</ul>
            <Link className="project-text-link workspace-panel-link" to="/app/profile">{t('profile.edit')}<ArrowRight aria-hidden="true" /></Link>
          </>}
        </section>
        <section className="workspace-panel" aria-labelledby="opportunities-heading">
          <h2 id="opportunities-heading">{t('workspace.opportunities')}</h2>
          <p>{t('workspace.opportunitiesDescription')}</p>
          <Link className="project-text-link workspace-panel-link" to="/app/jobs">{t('workspace.opportunitiesAction')}<ArrowRight aria-hidden="true" /></Link>
        </section>
      </aside>
    </div>
  </div>
}
