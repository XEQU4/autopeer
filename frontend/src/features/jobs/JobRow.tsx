import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { CoverageText, DemoLabel, Freshness } from './JobComponents'
import { SaveJobButton } from './SaveJobButton'
import { bookmarkDate, jobDate, localText, type JobCardData } from './types'

export function JobRow({ card, showCoverage, showPreferredCoverage = false, search = '', savedAt, onChange }: {
  card: JobCardData; showCoverage: boolean; showPreferredCoverage?: boolean; search?: string; savedAt?: number; onChange: (saved: boolean, restoreFocus: boolean) => void
}) {
  const { t, i18n } = useTranslation('jobs')
  const language = i18n.resolvedLanguage ?? 'en'
  const { job, saved, required_coverage } = card
  const title = localText(job.title, language)
  return <li className="job-row" data-job-id={job.id}>
    <div className="job-row-main"><DemoLabel job={job} /><h2><Link to={`/app/jobs/${job.id}${savedAt !== undefined ? '?from=saved' : search}`}>{title}<ArrowRight aria-hidden="true" /></Link></h2>
      <p>{localText(job.employer, language)}</p><p className="jobs-muted">{localText(job.location, language)} · {t(`arrangements.${job.arrangement}`)} · {t(`levels.${job.level}`)}</p>
      {savedAt === undefined && <p>{localText(job.description, language)}</p>}
    </div>
    <div className="job-row-comparison"><SaveJobButton jobId={job.id} title={title} saved={saved} explicitRemove={savedAt !== undefined} expired={job.effective_status === 'expired'} onChange={onChange} />
      {savedAt !== undefined && <p className="jobs-muted">{t('bookmarks.date', { date: bookmarkDate(savedAt, language) })}</p>}
      <Freshness job={job} />{showCoverage && <CoverageText value={required_coverage} group="required" />}{showCoverage && showPreferredCoverage && <CoverageText value={card.preferred_coverage} group="preferred" />}
      {job.is_demo && job.prepared_at ? <p className="jobs-muted">{t('prepared')}: {jobDate(job.prepared_at, language)}</p> : <p className="jobs-muted">{localText(job.source_name, language)} · {job.last_checked_at ? t('checked') + ': ' + jobDate(job.last_checked_at, language) : t('notChecked')}</p>}
      {job.is_demo && <p className="jobs-muted">{t('noPostingShort')}</p>}
    </div>
  </li>
}
