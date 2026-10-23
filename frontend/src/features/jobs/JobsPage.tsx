import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ComparisonScope, JobError } from './JobComponents'
import { useJobResource } from './useJobResource'
import { jobRoles, type Catalog } from './types'
import { JobRow } from './JobRow'
import './jobs.css'

export function JobsPage() {
  const { t } = useTranslation('jobs')
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const role = params.get('role') ?? ''
  const filter = new URLSearchParams()
  if (query) filter.set('q', query)
  if (role) filter.set('role', role)
  const search = filter.size ? `?${filter}` : ''
  const { data, error, retry, update } = useJobResource<Catalog>(`/me/jobs${search}`)
  return <div className="jobs-page"><header className="jobs-heading"><p className="eyebrow">{t('eyebrow')}</p><h1>{t('title')}</h1><p>{t('demoIntro')}</p></header>
    <form key={search} className="jobs-filters" role="search" aria-label={t('searchLabel')} onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const next = new URLSearchParams()
      const q = String(values.get('q') ?? '').trim()
      const r = String(values.get('role') ?? '')
      if (q) next.set('q', q)
      if (r) next.set('role', r)
      setParams(next)
    }}><div className="account-field"><label htmlFor="job-search">{t('searchTitle')}</label><input id="job-search" name="q" type="search" maxLength={120} defaultValue={query} /></div>
      <div className="account-field"><label htmlFor="job-role">{t('role')}</label><select id="job-role" name="role" defaultValue={role}><option value="">{t('allRoles')}</option>{jobRoles.map(value => <option key={value} value={value}>{t(`roles.${value}`)}</option>)}</select></div>
      <div className="form-actions"><Button><Search aria-hidden="true" />{t('search')}</Button><Button type="reset" variant="outline" onClick={() => setParams({})}>{t('reset')}</Button></div>
    </form>
    {error ? <JobError code={error} retry={retry} /> : !data ? <p role="status">{t('loading')}</p> : <>
      <ComparisonScope count={data.eligible_skill_count} />
      <div className="jobs-results-header"><p role="status">{t('resultCount', { count: data.items.length })}</p><p className="jobs-muted">{t('ordering')}</p></div>
      {data.items.length === 0 ? <div className="jobs-notice"><h2>{t(data.total_available === 0 ? 'empty' : 'noResults')}</h2><p>{t(data.total_available === 0 ? 'emptyHelp' : 'noResultsHelp')}</p>{data.total_available > 0 && <Button variant="outline" onClick={() => setParams({})}>{t('reset')}</Button>}</div> : <ul className="jobs-list">{data.items.map(card => <JobRow key={card.job.id} card={card} showCoverage={data.eligible_skill_count > 0} search={search} onChange={saved => update(current => ({ ...current, items: current.items.map(item => item.job.id === card.job.id ? { ...item, saved } : item) }))} />)}</ul>}
    </>}
  </div>
}
