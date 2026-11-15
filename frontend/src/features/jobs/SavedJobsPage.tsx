import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { CircleOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AccountChangedNotice, DemoLabel, JobSessionEndedNotice } from './JobComponents'
import { JobRow } from './JobRow'
import { SaveJobButton } from './SaveJobButton'
import { useJobResource } from './useJobResource'
import { bookmarkDate, localText, type SavedPageData, type TextVariants } from './types'
import './jobs.css'

export function SavedJobsPage() {
  const { t, i18n } = useTranslation('jobs')
  const { data, error, retry, update } = useJobResource<SavedPageData>('/me/saved-jobs')
  const page = useRef<HTMLDivElement>(null)
  const nextFocus = useRef<{ id?: string } | null>(null)
  const [announcement, setAnnouncement] = useState<{ title: TextVariants | null } | null>(null)
  const language = i18n.resolvedLanguage ?? 'en'
  useLayoutEffect(() => {
    if (!nextFocus.current) return
    const row = Array.from(page.current?.querySelectorAll<HTMLElement>('[data-job-id]') ?? []).find(item => item.dataset.jobId === nextFocus.current?.id)
    const target = row?.querySelector<HTMLElement>('[data-bookmark-control]') ?? page.current?.querySelector<HTMLElement>('[data-empty-action]') ?? page.current?.querySelector<HTMLElement>('h1')
    target?.focus()
    nextFocus.current = null
  }, [data])
  function removed(id: string, restoreFocus: boolean) {
    if (!data) return
    const index = data.items.findIndex(item => item.job_id === id)
    const item = data.items[index]
    if (restoreFocus) nextFocus.current = { id: (data.items[index + 1] ?? data.items[index - 1])?.job_id }
    setAnnouncement({ title: item?.vacancy?.job.title ?? null })
    update(current => ({ ...current, items: current.items.filter(value => value.job_id !== id) }))
  }
  return <div className="jobs-page" ref={page}><header className="jobs-heading"><h1 tabIndex={-1}>{t('bookmarks.title')}</h1><p>{t('bookmarks.intro')}</p></header>
    <p className="sr-only" role="status">{data && announcement && t('bookmarks.removed', { title: announcement.title ? localText(announcement.title, language) : t('bookmarks.unavailable') })}</p>
    {error === 'account_changed' ? <AccountChangedNotice /> : error === 'unauthenticated' ? <JobSessionEndedNotice /> : error ? <div className="jobs-notice" role="alert"><h2>{t('bookmarks.loadError')}</h2><p>{t('bookmarks.errorHelp')}</p><Button variant="outline" onClick={retry}>{t('retry')}</Button></div> : !data ? <p role="status">{t('bookmarks.loading')}</p> : data.items.length === 0 ?
      <section className="jobs-notice"><h2>{t('bookmarks.empty')}</h2><p>{t('bookmarks.emptyHelp')}</p><Button asChild><Link data-empty-action to="/app/jobs">{t('bookmarks.browse')}</Link></Button></section> :
      <ul className="jobs-list">{data.items.map(item => item.vacancy ? <JobRow key={item.job_id} card={item.vacancy} showCoverage={data.eligible_skill_count > 0} savedAt={item.saved_at} onChange={(saved, restoreFocus) => { if (!saved) removed(item.job_id, restoreFocus) }} /> :
        <li className="job-row" key={item.job_id} data-job-id={item.job_id}><div className="job-row-main"><DemoLabel job={{ is_demo: item.is_demo }} /><h2 className="job-unavailable-title"><CircleOff aria-hidden="true" />{t('bookmarks.unavailable')}</h2><p>{t('bookmarks.unavailableHelp')}</p><p className="jobs-muted">{t('bookmarks.date', { date: bookmarkDate(item.saved_at, language) })}</p></div>
          <SaveJobButton jobId={item.job_id} title={t('bookmarks.unavailable')} saved explicitRemove onChange={(saved, restoreFocus) => { if (!saved) removed(item.job_id, restoreFocus) }} />
        </li>)}</ul>}
  </div>
}
