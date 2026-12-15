import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Check, CircleMinus, ClipboardList, FlaskConical, HelpCircle, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { jobDate, localText, type Coverage, type Evidence, type Job, type RequirementMatch } from './types'

export function JobError({ code, retry }: { code: string; retry: () => void }) {
  const { t } = useTranslation('jobs')
  if (code === 'account_changed') return <AccountChangedNotice />
  if (code === 'unauthenticated') return <JobSessionEndedNotice />
  return <div className="jobs-notice" role="alert"><h2>{t(code === 'job_unavailable' ? 'unavailable' : 'loadError')}</h2><p>{t(code === 'job_unavailable' ? 'unavailableHelp' : 'errorHelp')}</p>{code !== 'job_unavailable' && <Button variant="outline" onClick={retry}>{t('retry')}</Button>}</div>
}

export function AccountChangedNotice() {
  const { t } = useTranslation('jobs')
  return <div className="jobs-notice" role="alert"><h2>{t('accountChanged.title')}</h2><p>{t('accountChanged.description')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('bookmarks.reload')}</Button></div>
}

export function JobSessionEndedNotice() {
  const { t } = useTranslation('jobs')
  return <div className="jobs-notice" role="alert"><h2>{t('sessionEnded.title')}</h2><p>{t('sessionEnded.description')}</p><Button variant="outline" onClick={() => window.location.reload()}>{t('bookmarks.reload')}</Button></div>
}

export function ComparisonScope({ count }: { count: number }) {
  const { t } = useTranslation('jobs')
  return <section className="jobs-scope"><p>{t('scope')}</p><p className="jobs-muted">{t('scopeLimit')}</p>{count === 0 && <div className="jobs-no-skills"><h2>{t('noSkills')}</h2><p>{t('noSkillsHelp')}</p><Link className="jobs-link" to="/app/projects">{t('reviewProjects')}</Link></div>}</section>
}

export function DemoLabel({ job }: { job: Pick<Job, 'is_demo'> }) {
  const { t } = useTranslation('jobs')
  return job.is_demo ? <p className="job-demo"><FlaskConical aria-hidden="true" />{t('demoLabel')}</p> : null
}

export function Freshness({ job }: { job: Job }) {
  const { t } = useTranslation('jobs')
  if (job.effective_status === 'active') return null
  return <div className="job-freshness" role="note"><p><AlertTriangle aria-hidden="true" />{t(`status.${job.effective_status}`)}</p><p>{t(job.effective_status === 'stale' ? 'staleHelp' : 'expiredHelp')}</p></div>
}

export function CoverageText({ value, group }: { value: Coverage; group: 'required' | 'preferred' }) {
  const { t } = useTranslation('jobs')
  return <div className="job-coverage"><p>{value.listed_tools ? t(`coverage.${group}`, { found: value.matched, count: value.listed_tools }) : t(`noTools.${group}`)}</p>{value.unknown > 0 && <p className="jobs-muted">{t('unknownCount', { count: value.unknown })}</p>}</div>
}

export function JobSource({ job }: { job: Job }) {
  const { t, i18n } = useTranslation('jobs')
  const language = i18n.resolvedLanguage ?? 'en'
  const safeURL = job.source_url && /^https?:\/\//i.test(job.source_url) ? job.source_url : null
  return <section className="job-source"><h2>{t('source')}</h2><p>{localText(job.source_name, language)}</p>
    <dl>{job.is_demo ? job.prepared_at && <div><dt>{t('prepared')}</dt><dd>{jobDate(job.prepared_at, language)}</dd></div> : <>
      <div><dt>{t('published')}</dt><dd>{job.published_at ? jobDate(job.published_at, language) : t('dateUnknown')}</dd></div>
      <div><dt>{t('checked')}</dt><dd>{job.last_checked_at ? jobDate(job.last_checked_at, language) : t('notChecked')}</dd></div>
    </>}{job.expires_at && <div><dt>{t('expires')}</dt><dd>{jobDate(job.expires_at, language)}</dd></div>}</dl>
    {job.is_demo ? <p className="jobs-muted">{t('noPosting')}</p> : <><p className="jobs-muted">{t('realFreshness')}</p>{safeURL && <a className="jobs-link" href={safeURL} target="_blank" rel="noopener noreferrer">{t('openOriginal')}<ExternalLink aria-hidden="true" /></a>}<p className="jobs-muted">{t('linkCaveat')}</p></>}
  </section>
}

function EvidenceSource({ source }: { source: Evidence }) {
  const { t } = useTranslation('jobs')
  const location = useLocation()
  return <div className="job-evidence-source"><Link className="jobs-link" to={`/app/projects/${source.project_id}`} state={{ jobReturn: location.pathname + location.search }}>{source.project_title}</Link>
    <p className="job-authored">{source.usage_context}</p><p className="jobs-muted">{t(`origin.${source.source_kind}`)} · {t('selfReported')} · {t('sourceVersion', { version: source.source_version })}</p>
    {source.fixture && <p>{t('fixtureEvidence')}</p>}
    {source.source_text !== source.usage_context && <details><summary>{t('sourceText')}</summary><blockquote className="job-authored">{source.source_text}</blockquote></details>}
  </div>
}

export function RequirementGroup({ items, coverage, group }: { items: RequirementMatch[]; coverage: Coverage; group: 'required' | 'preferred' }) {
  const { t, i18n } = useTranslation('jobs')
  return <section className="job-requirement-group" aria-labelledby={`${group}-heading`}><header><h2 id={`${group}-heading`}>{t(group)}</h2><CoverageText value={coverage} group={group} /></header>
    <ul className="job-requirements">{items.map((item, index) => {
      const Icon = item.state === 'matched' ? Check : item.state === 'not_found' ? CircleMinus : HelpCircle
      return <li className={`job-requirement job-requirement-${item.state}`} key={`${item.skill ?? 'unknown'}-${index}`}>
        <h3>{localText(item.text, i18n.resolvedLanguage ?? 'en')}</h3><p className="job-match-state"><Icon aria-hidden="true" />{t(`matchState.${item.state}`)}</p>
        {item.state === 'unknown' && <p className="jobs-muted">{t('unknownHelp')}</p>}
        {item.sources[0] && <EvidenceSource source={item.sources[0]} />}
        {item.sources.length > 1 && <details className="job-more-sources"><summary>{t('moreSources', { count: item.sources.length - 1 })}</summary>{item.sources.slice(1).map(source => <EvidenceSource key={source.claim_id} source={source} />)}</details>}
      </li>
    })}</ul>
  </section>
}

export function Nontechnical({ job }: { job: Job }) {
  const { t, i18n } = useTranslation('jobs')
  return <section className="job-nontechnical"><h2><ClipboardList aria-hidden="true" />{t('checkSeparately')}</h2><p className="jobs-muted">{t('checkHelp')}</p>
    {job.nontechnical.length ? <ul>{job.nontechnical.map((text, index) => <li key={index}>{localText(text, i18n.resolvedLanguage ?? 'en')}</li>)}</ul> : <p>{t('noConditions')}</p>}
  </section>
}
