import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, ArrowRight, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { ApiError, api } from '@/lib/api'
import { SessionRecovery } from '@/features/projects/SessionRecovery'
import { cities, roles, workPreferences, type Profile, type User } from './types'

export function ProfilePage({ onboarding = false }: { onboarding?: boolean }) {
  const { user } = useAuth()
  // Same-account authentication refreshes retain this draft; another owner gets
  // a new editor, including fresh request identities and validation feedback.
  return user && <ProfileEditor key={user.id} owner={user} onboarding={onboarding} />
}

function ProfileEditor({ owner, onboarding }: { owner: User; onboarding: boolean }) {
  const { updateProfile } = useAuth()
  const { t } = useTranslation('account')
  const navigate = useNavigate()
  const [values, setValues] = useState(() => ({ ...owner.profile }))
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [recovered, setRecovered] = useState(false)
  const busy = useRef(false)
  const editVersion = useRef(0)
  const lifetime = useRef({ active: false, epoch: 0 })
  const form = useRef<HTMLFormElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const focusReturn = useCallback(() => saveButton.current, [])
  const prefix = onboarding ? 'onboarding' : 'profile'
  useEffect(() => {
    const scope = lifetime.current
    scope.active = true
    ++scope.epoch
    return () => { scope.active = false; ++scope.epoch }
  }, [])

  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    ++editVersion.current
    setValues(previous => ({ ...previous, [key]: value }))
    setSaved(false)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    const scope = lifetime.current
    if (!scope.active || busy.current) return
    const epoch = scope.epoch
    const current = () => scope.active && epoch === scope.epoch
    const errors: Record<string, string> = {}
    if (!values.display_name.trim() || [...values.display_name.trim()].length > 80) errors.display_name = 'invalid_display_name'
    if (values.target_roles.length < 1 || values.target_roles.length > 3) errors.target_roles = 'invalid_target_roles'
    setFields(errors)
    setError('')
    setRecovered(false)
    setSaved(false)
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => {
        if (current()) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      })
      return
    }
    busy.current = true
    const savingVersion = editVersion.current
    setPending(true)
    const { display_name, target_roles, city, work_preference } = values
    try {
      // A different tab may have changed the cookie without changing this form.
      // Follow the project form's identity check before sending private values.
      const account = await api<User>('/auth/me', { redirectOnUnauthorized: false })
      if (!current()) return
      if (account.id !== owner.id) throw new ApiError('account_changed')
      const profile = await api<Profile>('/me/profile', {
        method: 'PATCH', body: { display_name, target_roles, city, work_preference }, redirectOnUnauthorized: false, expectedOwnerId: owner.id,
      })
      if (!current()) return
      updateProfile(owner.id, profile)
      // Preserve any edits made while the save request was in flight.
      setValues(current => current === values ? profile : current)
      setSaved(savingVersion === editVersion.current)
      if (onboarding) navigate('/app', { replace: true })
    } catch (failure) {
      if (!current()) return
      const issue = failure instanceof ApiError ? failure : new ApiError('request_failed')
      setError(issue.code)
      setFields(issue.fields)
      if (issue.code === 'unauthenticated' || issue.code === 'account_changed') setRecovery(true)
    } finally {
      if (current()) { busy.current = false; setPending(false) }
    }
  }

  return <div className="account-grid profile-grid">
    <section className="account-intro">
      <p className="eyebrow">{t(`${prefix}.label`)}</p>
      <h1>{t(`${prefix}.heading`)}</h1>
      <p className="account-lead">{t(`${prefix}.description`)}</p>
      <div className="profile-privacy"><LockKeyhole aria-hidden="true" /><p>{t('profile.privateNote')}</p></div>
    </section>
    <section className="account-form-region" aria-labelledby="profile-form-heading">
      <form ref={form} className="account-form" onSubmit={submit} noValidate aria-busy={pending}>
        <h2 id="profile-form-heading">{t('profile.details')}</h2>
        <div className="account-field">
          <label htmlFor="display-name">{t('profile.name')}</label>
          <input id="display-name" name="display_name" autoComplete="nickname" required value={values.display_name}
            onChange={e => change('display_name', e.target.value)} aria-invalid={Boolean(fields.display_name)} aria-describedby={fields.display_name ? 'name-error' : undefined} />
          {fields.display_name && <p id="name-error" className="field-error">{t(`errors.${fields.display_name}`)}</p>}
        </div>
        <fieldset className="role-fieldset" aria-describedby={`roles-hint${fields.target_roles ? ' roles-error' : ''}`}>
          <legend>{t('profile.roles')}</legend>
          <p id="roles-hint" className="field-hint">{t('profile.rolesHint')}</p>
          <p className="field-hint profile-role-count" aria-live="polite">{t('profile.rolesSelected', { count: values.target_roles.length })}</p>
          <div className="role-options">{roles.map((role, index) => <label className="role-option" key={role}>
            <input type="checkbox" name="target_roles" value={role} checked={values.target_roles.includes(role)}
              aria-invalid={index === 0 && Boolean(fields.target_roles)} aria-describedby={fields.target_roles ? 'roles-error' : undefined}
              onChange={e => change('target_roles', e.target.checked ? [...values.target_roles, role] : values.target_roles.filter(item => item !== role))} />
            <span>{t(`roles.${role}`)}</span>
          </label>)}</div>
          {fields.target_roles && <p id="roles-error" className="field-error">{t(`errors.${fields.target_roles}`)}</p>}
        </fieldset>
        <div className="profile-selects">
          <div className="account-field">
            <label htmlFor="city">{t('profile.city')}</label>
            <select id="city" value={values.city ?? ''} onChange={e => change('city', (e.target.value || null) as Profile['city'])}>
              <option value="">{t('unspecified')}</option>{cities.map(city => <option key={city} value={city}>{t(`cities.${city}`)}</option>)}
            </select>
          </div>
          <div className="account-field">
            <label htmlFor="work-preference">{t('profile.work')}</label>
            <select id="work-preference" value={values.work_preference ?? ''} onChange={e => change('work_preference', (e.target.value || null) as Profile['work_preference'])}>
              <option value="">{t('unspecified')}</option>{workPreferences.map(work => <option key={work} value={work}>{t(`work.${work}`)}</option>)}
            </select>
          </div>
        </div>
        <div className="form-message" aria-live="polite" aria-atomic="true">
          {error === 'unauthenticated' || error === 'account_changed' ? <div className="project-notice" role="alert" data-profile-recovery>
            <p className="field-error">{t(error === 'account_changed' ? 'errors.account_changed' : 'profile.sessionEnded')}</p>
            <Button type="button" variant="outline" onClick={() => setRecovery(true)}>{t('profile.signIn')}</Button>
          </div> : error && <p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>}
          {recovered && <p data-profile-recovered>{t('profile.sessionRecovered', { action: t(`${prefix}.save`) })}</p>}
          {saved && <p className="save-success"><Check size={20} aria-hidden="true" />{t('profile.saved')}</p>}
        </div>
        <div className="form-actions"><Button ref={saveButton} type="submit" disabled={pending}>{t(pending ? 'working' : `${prefix}.save`)}{onboarding && <ArrowRight aria-hidden="true" />}</Button>
          {!onboarding && <Link to="/app">{t('workspace.back')}</Link>}</div>
      </form>
    </section>
    {recovery && <SessionRecovery description={t(error === 'account_changed' ? 'errors.account_changed' : 'profile.recoveryDescription')} showLanguageSwitcher focusReturn={focusReturn}
      onClose={() => setRecovery(false)} onRecovered={() => { setError(''); setRecovered(true) }} />}
  </div>
}
