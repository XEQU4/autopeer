import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { ProjectList } from '@/features/projects/ProjectList'

export function WorkspacePage() {
  const { user } = useAuth()
  const { t } = useTranslation(['account', 'projects', 'jobs'])
  const profile = user!.profile
  return <div className="workspace">
    <header className="workspace-heading">
      <div><p className="eyebrow"><span className="accent-rule" aria-hidden="true" />{t('workspace.title')}</p>
        <h1>{t('workspace.greeting', { name: profile.display_name })}</h1>
        <p className="account-lead">{t('workspace.description')}</p></div>
      <Button asChild><Link to="/app/projects/new"><Plus aria-hidden="true" />{t('projects:add')}</Link></Button>
    </header>
    <Link className="project-text-link" to="/app/jobs">{t('jobs:compareAction')}</Link>
    <section className="workspace-row" aria-labelledby="projects-heading">
      <div className="workspace-rail"><span aria-hidden="true">01 /</span><h2 id="projects-heading">{t('workspace.projects')}</h2></div>
      <ProjectList recent />
    </section>
    <section className="workspace-row" aria-labelledby="preferences-heading"><div className="workspace-rail"><h2 id="preferences-heading">{t('workspace.preferences')}</h2></div><div><p>{profile.target_roles.map(role => t(`roles.${role}`)).join(' · ')}</p><Link className="project-text-link" to="/app/profile">{t('profile.edit')}</Link></div></section>
  </div>
}
