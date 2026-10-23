import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { FolderOpen, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { savedDate, type ProjectPage } from './types'

export function ProjectList({ recent = false }: { recent?: boolean }) {
  const { t } = useTranslation('projects')
  const [offset, setOffset] = useState(0)
  const [attempt, setAttempt] = useState(0)
  return <ProjectListResult key={`${offset}:${attempt}`} offset={offset} limit={recent ? 3 : 20} onRetry={() => setAttempt(value => value + 1)} onPage={setOffset} recent={recent} tBack={t('previous')} />
}

function ProjectListResult({ offset, limit, onRetry, onPage, recent, tBack }: { offset: number; limit: number; onRetry: () => void; onPage: (offset: number) => void; recent: boolean; tBack: string }) {
  const { t, i18n } = useTranslation('projects')
  const [data, setData] = useState<ProjectPage | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void api<ProjectPage>(`/me/projects?limit=${limit}&offset=${offset}`).then(result => { if (active) setData(result) }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [limit, offset])
  if (failed) return <div className="project-notice"><p role="alert">{t('errors.load')}</p><Button variant="outline" onClick={onRetry}>{t('retry')}</Button></div>
  if (!data) return <p role="status">{t('loading')}</p>
  if (!data.items.length && offset === 0) return <div className="workspace-empty"><FolderOpen size={32} aria-hidden="true" /><div><h3>{t('empty.title')}</h3><p>{t('empty.description')}</p><Button asChild className="project-empty-action"><Link to="/app/projects/new"><Plus aria-hidden="true" />{t('add')}</Link></Button></div></div>
  return <div className="project-list-region"><ul className="project-list">{data.items.map(project => <li key={project.id}>
    <div className="project-meta"><span>{t('draft')}</span>{project.kind && <span>{t(`kinds.${project.kind}`)}</span>}</div>
    <h3><Link to={`/app/projects/${project.id}`} aria-label={t('open', { title: project.title })}>{project.title}</Link></h3>
    {project.summary && <p className="project-excerpt">{Array.from(project.summary).slice(0, 180).join('')}{Array.from(project.summary).length > 180 ? '…' : ''}</p>}
    <p className="project-meta">{t('lastSaved', { date: savedDate(project.updated_at, i18n.resolvedLanguage ?? 'en') })}</p>
  </li>)}</ul>
    {recent ? <Link className="project-text-link" to="/app/projects">{t('all')}</Link> : <nav className="form-actions" aria-label={t('pagination')}>
      {offset > 0 && <Button variant="outline" onClick={() => onPage(Math.max(0, offset - limit))}>{tBack}</Button>}
      {data.next_offset !== null && <Button variant="outline" onClick={() => onPage(data.next_offset!)}>{t('next')}</Button>}
    </nav>}
  </div>
}
