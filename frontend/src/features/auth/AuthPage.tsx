import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useBeforeUnload, useBlocker } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { ApiError, api } from '@/lib/api'
import type { User } from '@/features/profile/types'
import { passwordError } from './password'
import { withAuthLock } from './auth-lock'

export function AuthPage({ mode }: { mode: 'register' | 'login' }) {
  const { t } = useTranslation('account')
  const { establish } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const busy = useRef(false)
  const allowLeave = useRef(false)
  const lifetime = useRef({ active: false, epoch: 0 })
  const form = useRef<HTMLFormElement>(null)
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    busy.current && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname,
  )
  const latestBlocker = useRef(blocker)
  useLayoutEffect(() => { latestBlocker.current = blocker }, [blocker])
  useBeforeUnload(event => {
    if (busy.current && !allowLeave.current) { event.preventDefault(); event.returnValue = '' }
  })
  useEffect(() => {
    const scope = lifetime.current
    scope.active = true
    ++scope.epoch
    return () => { scope.active = false; ++scope.epoch }
  }, [])

  function resetBlockedNavigation() {
    const current = latestBlocker.current
    if (current.state === 'blocked') current.reset()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const scope = lifetime.current
    if (!scope.active || busy.current) return
    const epoch = scope.epoch
    const current = () => scope.active && epoch === scope.epoch
    const errors: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'invalid_email'
    const passwordIssue = passwordError(password)
    if (passwordIssue) errors.password = passwordIssue
    setFields(errors)
    setError('')
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => { if (current()) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus() })
      return
    }
    busy.current = true
    allowLeave.current = false
    setPending(true)
    try {
      await withAuthLock(async () => {
        if (!current()) return
        const user = await api<User>(`/auth/${mode}`, { method: 'POST', body: { email, password } })
        if (!current()) return
        // The redirect after a successful response is intentional, not a blocked user navigation.
        allowLeave.current = true
        resetBlockedNavigation()
        setPassword('')
        establish(user)
      })
    } catch (failure) {
      if (!current()) return
      const issue = failure instanceof ApiError ? failure : new ApiError('request_failed')
      setError(issue.code)
      setFields(issue.fields)
    } finally {
      if (current()) {
        busy.current = false
        setPending(false)
        resetBlockedNavigation()
      }
    }
  }

  return <div className="account-grid auth-grid">
    <section className="account-intro">
      <p className="eyebrow">{t('intro.label')}</p>
      <h1>{t(`${mode}.heading`)}</h1>
      <p className="account-lead">{t(`${mode}.description`)}</p>
      <div className="auth-privacy"><LockKeyhole aria-hidden="true" /><p>{t('intro.note')}</p></div>
    </section>
    <section className="account-form-region" aria-labelledby="auth-heading">
      <form ref={form} onSubmit={submit} noValidate className="account-form" aria-busy={pending}>
        <h2 id="auth-heading">{t(`${mode}.title`)}</h2>
        <div className="account-field">
          <label htmlFor="email">{t('email')}</label>
          <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={320}
            value={email} disabled={pending} onChange={e => setEmail(e.target.value)} aria-invalid={Boolean(fields.email)} aria-describedby={fields.email ? 'email-error' : undefined} />
          {fields.email && <p id="email-error" className="field-error">{t(`errors.${fields.email}`)}</p>}
        </div>
        <div className="account-field">
          <label htmlFor="password">{t('password')}</label>
          <div className="password-control">
            <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required
              value={password} disabled={pending} onChange={e => setPassword(e.target.value)} aria-invalid={Boolean(fields.password)} aria-describedby={`password-hint${fields.password ? ' password-error' : ''}`} />
            <button type="button" disabled={pending} aria-label={t(visible ? 'hidePassword' : 'showPassword')} aria-controls="password" aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
            </button>
          </div>
          <p id="password-hint" className="field-hint">{t(mode === 'register' ? 'register.passwordHint' : 'passwordHint')}</p>
          {fields.password && <p id="password-error" className="field-error">{t(`errors.${fields.password}`)}</p>}
        </div>
        <div className="form-message" aria-live="polite" aria-atomic="true">{error && <p className="field-error">{error === 'service_unavailable' ? t('authOutcomeUnknown') : t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>}</div>
        {blocker.state === 'blocked' && <div className="project-notice" role="alert"><p>{t('authPendingNavigation')}</p><Button type="button" variant="outline" onClick={() => blocker.reset()}>{t('authStay')}</Button></div>}
        <Button type="submit" disabled={pending}>{t(pending ? `${mode}.pending` : `${mode}.action`)}<ArrowRight aria-hidden="true" /></Button>
        <p className="account-alternative">{t(`${mode}.alternative`)} <Link to={mode === 'register' ? '/login' : '/register'}>{t(mode === 'register' ? 'login.title' : 'register.title')}</Link></p>
      </form>
    </section>
  </div>
}
