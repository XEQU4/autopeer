import { Link, useLocation, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ComparisonScope, DemoLabel, Freshness, JobError, JobSource, Nontechnical, RequirementGroup } from './JobComponents'
import { useJobResource } from './useJobResource'
import { localText, type JobDetailData } from './types'
import { SaveJobButton } from './SaveJobButton'
import { jobBackTarget } from './navigation'
import './jobs.css'

export function JobDetailPage() {
  const { jobId } = useParams()
  const location = useLocation()
  const { t, i18n } = useTranslation('jobs')
  const { data, error, retry, update } = useJobResource<JobDetailData>(`/me/jobs/${encodeURIComponent(jobId!)}`)
  const back = jobBackTarget(location.search)
  const language = i18n.resolvedLanguage ?? 'en'
  const job = data?.job
  return <div className="jobs-page job-detail"><Link className="jobs-link" to={back}>{t(back === '/app/saved-jobs' ? 'bookmarks.back' : 'back')}</Link>
    {error ? <JobError code={error} retry={retry} /> : !job || !data ? <p role="status">{t('loadingDetail')}</p> : <>
      <header className="jobs-heading"><DemoLabel job={job} /><h1>{localText(job.title, language)}</h1><p>{localText(job.employer, language)}</p><Freshness job={job} /></header>
      <a className="jobs-link job-comparison-jump" href="#job-comparison">{t('jumpToComparison')}</a>
      <SaveJobButton key={job.id} jobId={job.id} title={localText(job.title, language)} saved={data.saved} expired={job.effective_status === 'expired'} onChange={saved => update(current => ({ ...current, saved }))} />
      <ComparisonScope count={data.eligible_skill_count} />
      <div className="job-detail-grid"><aside className="job-overview" aria-label={t('overview')}><h2>{t('overview')}</h2><p>{localText(job.description, language)}</p>
        <dl>{[['role', t(`roles.${job.role}`)], ['level', t(`levels.${job.level}`)], ['location', localText(job.location, language)], ['arrangement', t(`arrangements.${job.arrangement}`)], ['employment', t(`employmentTypes.${job.employment_type}`)]].map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
        <JobSource job={job} />
      </aside><section id="job-comparison" className="job-comparison" tabIndex={-1} aria-labelledby="comparison-heading"><div className="jobs-results-header"><h2 id="comparison-heading">{t('comparison')}</h2><Button variant="outline" onClick={retry}><RefreshCw aria-hidden="true" />{t('refresh')}</Button></div>
        <RequirementGroup items={data.comparison.required} coverage={data.comparison.required_coverage} group="required" />
        <RequirementGroup items={data.comparison.preferred} coverage={data.comparison.preferred_coverage} group="preferred" />
        <p className="jobs-gap-note">{t('notFoundNote')}</p><Nontechnical job={job} />
      </section></div>
    </>}
  </div>
}
