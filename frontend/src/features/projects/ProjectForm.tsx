import { useContext, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import type { User } from '@/features/profile/types'
import { emptyProject, projectKinds, projectValues, type Project, type ProjectValues } from './types'
import { ProjectDialog } from './ProjectDialog'
import { SessionRecovery } from './SessionRecovery'
import { CreationRecoveryContext } from './creation-recovery-context'

type FormProps = { project?: Project; recoveredValues?: ProjectValues }
type CreationAttempt = { request_id: string; values: Readonly<ProjectValues> }

export function ProjectForm(props: FormProps) {
  const { user } = useAuth()
  return user ? <ProjectEditor key={`${user.id}:${props.project?.id ?? 'new'}`} {...props} ownerId={user.id} /> : null
}

function ProjectEditor({ project, recoveredValues, ownerId }: FormProps & { ownerId: string }) {
  const { t } = useTranslation('projects')
  const creationRecovery = useContext(CreationRecoveryContext)
  const consumeRecovery = creationRecovery?.consume
  const navigate = useNavigate()
  const [values, setValues] = useState<ProjectValues>(() => recoveredValues ?? (project ? projectValues(project) : { ...emptyProject }))
  const [baseline, setBaseline] = useState(() => JSON.stringify(project ? projectValues(project) : emptyProject))
  const [version, setVersion] = useState(project?.version)
  const [attempt, setAttempt] = useState<CreationAttempt | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const [validationFocus, setValidationFocus] = useState(0)
  const [recovery, setRecovery] = useState(false)
  const [reload, setReload] = useState(false)
  const busy = useRef(false)
  const lifetime = useRef(0)
  const allowLeave = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const dirty = JSON.stringify(values) !== baseline
  const unresolved = attempt !== null
  const terminalCreationError = error === 'project_creation_conflict' || error === 'project_creation_deleted'
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowLeave.current && (dirty || unresolved || busy.current) && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload(event => { if (!allowLeave.current && (dirty || unresolved || busy.current)) { event.preventDefault(); event.returnValue = '' } })
  useLayoutEffect(() => {
    if (!validationFocus) return
    // Run only for an explicit local validation failure, after errors commit.
    // DOM order also handles fields whose validation rules run in another order.
    const target = form.current?.querySelector<HTMLElement>('[name][aria-invalid="true"]:not(:disabled)')
    const details = target?.closest('details')
    // Reopen even if the user collapsed it while the same errors were present.
    if (details) details.open = true
    target?.focus()
  }, [validationFocus])
  useEffect(() => {
    lifetime.current += 1
    return () => { lifetime.current += 1 }
  }, [])
  useEffect(() => {
    if (project && recoveredValues) consumeRecovery?.(project.id)
  }, [consumeRecovery, project, recoveredValues])
  useEffect(() => {
    function beforeLogout(event: Event) {
      if ((dirty || unresolved || busy.current) && !window.confirm(t(unresolved ? 'creation.logout' : 'discard.logout'))) event.preventDefault()
      else allowLeave.current = true
    }
    function logoutFailed() { allowLeave.current = false }
    window.addEventListener('autopeer:before-logout', beforeLogout)
    window.addEventListener('autopeer:logout-failed', logoutFailed)
    return () => {
      window.removeEventListener('autopeer:before-logout', beforeLogout)
      window.removeEventListener('autopeer:logout-failed', logoutFailed)
    }
  }, [dirty, unresolved, t])

  function change<K extends keyof ProjectValues>(key: K, value: ProjectValues[K]) {
    setValues(current => ({ ...current, [key]: value }))
  }
  function reportFailure(error: unknown) {
    const failure = error instanceof ApiError ? error : new ApiError('service_unavailable')
    setError(failure.code)
    setFields(failure.fields)
    if (failure.code === 'unauthenticated' || failure.code === 'account_changed') setRecovery(true)
  }
  async function checkAccount(isCurrent: () => boolean) {
    const account = await api<User>('/auth/me', { redirectOnUnauthorized: false })
    if (!isCurrent()) return false
    if (account.id !== ownerId) throw new ApiError('account_changed')
    return true
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    // Recovery submits the original snapshot, even if newer local input is invalid.
    if (!attempt) {
      const invalid: Record<string, string> = {}
      if (!values.title.trim() || Array.from(values.title).length > 160) invalid.title = 'invalid_title'
      for (const [key, limit] of [['summary', 10000], ['personal_contribution', 10000], ['personal_role', 200]] as const) {
        if (Array.from(values[key]).length > limit) invalid[key] = `invalid_${key}`
      }
      for (const key of ['start_month', 'end_month'] as const) {
        if (values[key] && !/^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(values[key])) invalid[key] = 'invalid_month'
        if (form.current?.querySelector<HTMLInputElement>(`[name="${key}"]`)?.validity.badInput) invalid[key] = 'invalid_month'
      }
      if (values.start_month && values.end_month && values.end_month < values.start_month) invalid.end_month = 'reversed_dates'
      if (Object.keys(invalid).length) {
        setFields(invalid); setError('validation_error')
        setValidationFocus(request => request + 1)
        return
      }
    }
    const generation = lifetime.current
    const isCurrent = () => lifetime.current === generation
    busy.current = true; setPending(true); setError(''); setFields({})
    try {
      if (!await checkAccount(isCurrent)) return
      let submitted = attempt
      if (!project && !submitted) {
        submitted = { request_id: crypto.randomUUID(), values: Object.freeze({ ...values }) }
        setAttempt(submitted)
      }
      const saved = await api<Project>(project ? `/me/projects/${project.id}` : '/me/projects', {
        method: project ? 'PATCH' : 'POST',
        body: project ? { ...values, version } : { ...submitted!.values, request_id: submitted!.request_id },
        redirectOnUnauthorized: false,
        expectedOwnerId: ownerId,
      })
      if (!isCurrent()) return
      if (submitted && JSON.stringify(values) !== JSON.stringify(submitted.values)) {
        creationRecovery!.remember({ ownerId, project: saved, values: { ...values } })
        allowLeave.current = true
        navigate(`/app/projects/${saved.id}/edit`, { replace: true })
        return
      }
      allowLeave.current = true
      navigate(`/app/projects/${saved.id}`, { replace: true, state: attempt ? null : { savedVersion: saved.version } })
    } catch (error) {
      if (!isCurrent()) return
      // A first request rejected before creation cannot have committed a project.
      if (!attempt && error instanceof ApiError && ['validation_error', 'account_changed'].includes(error.code)) setAttempt(null)
      reportFailure(error)
    } finally { if (isCurrent()) { busy.current = false; setPending(false) } }
  }
  async function loadSaved() {
    if (!project || busy.current) return
    const generation = lifetime.current
    const isCurrent = () => lifetime.current === generation
    busy.current = true; setPending(true)
    try {
      if (!await checkAccount(isCurrent)) return
      const saved = await api<Project>(`/me/projects/${project.id}`, { redirectOnUnauthorized: false, expectedOwnerId: ownerId })
      if (!isCurrent()) return
      const nextValues = projectValues(saved)
      setValues(nextValues); setBaseline(JSON.stringify(nextValues)); setVersion(saved.version)
      setError(''); setFields({}); setReload(false)
    } catch (error) { if (isCurrent()) { reportFailure(error); setReload(false) } }
    finally { if (isCurrent()) { busy.current = false; setPending(false) } }
  }
  function fieldError(key: string) {
    const code = fields[key]
    if (!code) return null
    return <p id={`${key}-error`} className="field-error">{t(`errors.${code === 'invalid_field' ? `invalid_${key}` : code}`, { defaultValue: t('errors.invalid_value') })}</p>
  }
  function attributes(key: keyof ProjectValues, hint = false) {
    return { id: key, name: key, disabled: pending, 'aria-invalid': Boolean(fields[key]), 'aria-describedby': [hint ? `${key}-hint` : '', fields[key] ? `${key}-error` : ''].filter(Boolean).join(' ') || undefined }
  }
  return <>
    <form ref={form} className="project-form" noValidate aria-busy={pending} onSubmit={event => void save(event)}>
      {recoveredValues && dirty && <div className="project-notice" role="status" data-project-creation-recovered><p>{t('creation.recovered')}</p></div>}
      <div className="account-field"><label htmlFor="title">{t('fields.title')}</label><input {...attributes('title')} value={values.title} onChange={event => change('title', event.target.value)} autoComplete="off" required />{fieldError('title')}</div>
      <div className="account-field"><label htmlFor="summary">{t('fields.summary')}</label><p id="summary-hint" className="project-hint">{t('hints.summary')}</p><textarea {...attributes('summary', true)} rows={6} value={values.summary} onChange={event => change('summary', event.target.value)} placeholder={t('placeholders.summary')} />{fieldError('summary')}</div>
      <div className="account-field project-personal"><label htmlFor="personal_contribution">{t('fields.personal_contribution')}</label><p id="personal_contribution-hint" className="project-hint">{t('hints.personal_contribution')}</p><textarea {...attributes('personal_contribution', true)} rows={7} value={values.personal_contribution} onChange={event => change('personal_contribution', event.target.value)} placeholder={t('placeholders.personal_contribution')} />{fieldError('personal_contribution')}</div>
      <div className="account-field"><label htmlFor="personal_role">{t('fields.personal_role')}</label><input {...attributes('personal_role')} value={values.personal_role} onChange={event => change('personal_role', event.target.value)} placeholder={t('placeholders.personal_role')} />{fieldError('personal_role')}</div>
      <details className="project-secondary" open={Boolean(fields.kind || fields.start_month || fields.end_month) || undefined}>
        <summary>{t('details')}</summary><div className="project-secondary-fields">
          <div className="account-field"><label htmlFor="kind">{t('fields.kind')}</label><select {...attributes('kind')} value={values.kind ?? ''} onChange={event => change('kind', (event.target.value || null) as ProjectValues['kind'])}><option value="">{t('unspecified')}</option>{projectKinds.map(kind => <option key={kind} value={kind}>{t(`kinds.${kind}`)}</option>)}</select>{fieldError('kind')}</div>
          <div className="project-months">{(['start_month', 'end_month'] as const).map(key => <div className="account-field" key={key}><label htmlFor={key}>{t(`fields.${key}`)}</label><input {...attributes(key)} type="month" min="0001-01" max="9999-12" placeholder={t('monthFormat')} value={values[key] ?? ''} disabled={pending || key === 'end_month' && values.ongoing} onChange={event => change(key, event.target.value || null)} />{fieldError(key)}</div>)}</div>
          <label className="project-checkbox"><input type="checkbox" checked={values.ongoing} disabled={pending} onChange={event => setValues(current => ({ ...current, ongoing: event.target.checked, end_month: event.target.checked ? null : current.end_month }))} />{t('fields.ongoing')}</label><p className="project-hint">{t('hints.dates')}</p>
        </div>
      </details>
      {attempt && !pending && !terminalCreationError && <div className="project-notice" role="status" data-project-creation-recovery><p>{t('creation.uncertain')}</p>{JSON.stringify(values) !== JSON.stringify(attempt.values) && <p>{t('creation.newer')}</p>}</div>}
      {error && <div className="project-notice" role="alert"><p className={error === 'project_conflict' ? '' : 'field-error'}>{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>
        {error === 'project_conflict' && <Button type="button" variant="outline" onClick={() => setReload(true)} disabled={pending}>{t('conflict.load')}</Button>}
        {(error === 'unauthenticated' || error === 'account_changed') && <Button type="button" variant="outline" onClick={() => setRecovery(true)}>{t('session.action')}</Button>}
      </div>}
      <div className="form-actions"><Button disabled={pending || terminalCreationError}>{t(pending ? 'saving' : unresolved ? 'creation.retry' : 'save')}</Button><Link to={project ? `/app/projects/${project.id}` : '/app/projects'}>{t('cancel')}</Link><span role="status" className="project-hint">{pending ? t('saving') : dirty && !unresolved ? t('unsaved') : ''}</span></div>
    </form>
    {blocker.state === 'blocked' && <ProjectDialog title={t(unresolved ? 'creation.leaveTitle' : 'discard.title')} onCancel={() => blocker.reset()}><p>{t(unresolved ? 'creation.leave' : 'discard.description')}</p><div className="form-actions"><Button variant="outline" data-dialog-cancel onClick={() => blocker.reset()}>{t('discard.stay')}</Button><Button className="project-destructive" onClick={() => blocker.proceed()}>{t(unresolved ? 'creation.leaveAction' : 'discard.action')}</Button></div></ProjectDialog>}
    {reload && <ProjectDialog title={t('conflict.title')} busy={pending} onCancel={() => setReload(false)}><p>{t('conflict.description')}</p><div className="form-actions"><Button variant="outline" data-dialog-cancel disabled={pending} onClick={() => setReload(false)}>{t('cancel')}</Button><Button disabled={pending} onClick={() => void loadSaved()}>{t(pending ? 'loading' : 'conflict.load')}</Button></div></ProjectDialog>}
    {recovery && <SessionRecovery showLanguageSwitcher description={error === 'account_changed' ? t('errors.account_changed') : undefined} onClose={() => setRecovery(false)} onRecovered={() => setError('')} />}
  </>
}
