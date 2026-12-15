import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, FolderOpen, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import { savedDate, type ProjectPage } from './types'

export function ProjectList({ recent = false }: { recent?: boolean }) {
  const { t, i18n } = useTranslation('projects')
  const { user } = useAuth()
  const [offset, setOffset] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const ownerId = user?.id
  const limit = recent ? 3 : 20
  const key = `${ownerId ?? ''}:${offset}:${limit}:${attempt}`
  const generation = useRef(0)
  const lockedOwner = useRef<string | null>(null)
  const currentOwner = useRef(ownerId)
  const mounted = useRef(false)
  const [changedOwner, setChangedOwner] = useState<string | null>(null)
  const [result, setResult] = useState<{ key: string; data?: ProjectPage; error?: string }>({ key: '' })
  useLayoutEffect(() => { currentOwner.current = ownerId }, [ownerId])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (!ownerId) return
    let active = true
    const requestOwner = ownerId
    function load() {
      if (lockedOwner.current === requestOwner) return
      const request = ++generation.current
      // Hide the previous page while checking the active session again.
      setResult({ key })
      void api<ProjectPage>(`/me/projects?limit=${limit}&offset=${offset}`, { expectedOwnerId: requestOwner, redirectOnUnauthorized: false }).then(data => {
        if (active && lockedOwner.current !== requestOwner && request === generation.current) setResult({ key, data })
      }, failure => {
        const error = failure instanceof ApiError ? failure.code : 'service_unavailable'
        // A delayed 409 for another page still proves the account changed.
        if (error === 'account_changed' && mounted.current && currentOwner.current === requestOwner) {
          lockedOwner.current = requestOwner
          ++generation.current
          setChangedOwner(requestOwner)
          setResult({ key, error })
        } else if (active && request === generation.current && lockedOwner.current !== requestOwner) setResult({ key, error })
      })
    }
    function visible() { if (document.visibilityState === 'visible') load() }
    load()
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', visible)
    return () => { active = false; window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visible) }
  }, [ownerId, limit, offset, key])
  const accountChanged = Boolean(ownerId && changedOwner === ownerId)
  const data = !accountChanged && result.key === key ? result.data : undefined
  const failed = result.key === key && result.error
  if (accountChanged) return <div className="project-notice" role="alert"><p>{t('listAccountChanged.description')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('listAccountChanged.reload')}</Button></div>
  if (failed === 'unauthenticated') return <div className="project-notice" role="alert"><p>{t('listAccountChanged.sessionEnded')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('listAccountChanged.reload')}</Button></div>
  if (failed) return <div className="project-notice"><p role="alert">{t('errors.load')}</p><Button variant="outline" onClick={() => setAttempt(value => value + 1)}>{t('retry')}</Button></div>
  if (!data) return <p role="status">{t('loading')}</p>
  if (!data.items.length && offset === 0) return <div className="workspace-empty"><FolderOpen size={32} aria-hidden="true" /><div><h3>{t('empty.title')}</h3><p>{t('empty.description')}</p><Button asChild className="project-empty-action"><Link to="/app/projects/new"><Plus aria-hidden="true" />{t('add')}</Link></Button></div></div>
  return <div className="project-list-region"><ul className="project-list">{data.items.map(project => <li className="project-card" key={project.id}>
    <div className="project-meta"><span>{t('draft')}</span>{project.kind && <span>{t(`kinds.${project.kind}`)}</span>}</div>
    <h3><Link to={`/app/projects/${project.id}`} aria-label={t('open', { title: project.title })}><span>{project.title}</span><ArrowRight aria-hidden="true" /></Link></h3>
    {project.summary ? <p className="project-excerpt">{Array.from(project.summary).slice(0, 180).join('')}{Array.from(project.summary).length > 180 ? '…' : ''}</p> : <p className="project-hint">{t('summaryMissing')}</p>}
    <p className="project-meta">{t('lastSaved', { date: savedDate(project.updated_at, i18n.resolvedLanguage ?? 'en') })}</p>
  </li>)}</ul>
    {recent ? <Link className="project-text-link" to="/app/projects">{t('all')}</Link> : <nav className="form-actions" aria-label={t('pagination')}>
      {offset > 0 && <Button variant="outline" onClick={() => setOffset(Math.max(0, offset - limit))}>{t('previous')}</Button>}
      {data.next_offset !== null && <Button variant="outline" onClick={() => setOffset(data.next_offset!)}>{t('next')}</Button>}
    </nav>}
  </div>
}
