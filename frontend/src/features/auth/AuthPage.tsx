import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { ApiError, api } from '@/lib/api'
import type { User } from '@/features/profile/types'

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
  const form = useRef<HTMLFormElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const errors: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'invalid_email'
    const passwordLength = [...password].length
    if (passwordLength < 8 || passwordLength > 128) errors.password = 'invalid_password'
    setFields(errors)
    setError('')
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    busy.current = true
    setPending(true)
    try {
      const user = await api<User>(`/auth/${mode}`, { method: 'POST', body: { email, password } })
      setPassword('')
      establish(user)
    } catch (failure) {
      const issue = failure instanceof ApiError ? failure : new ApiError('request_failed')
      setError(issue.code)
      setFields(issue.fields)
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <div className="account-grid">
    <section className="account-intro">
      <p className="eyebrow"><span className="accent-rule" aria-hidden="true" />{t('intro.label')}</p>
      <h1>{t(`${mode}.heading`)}</h1>
      <p className="account-lead">{t(`${mode}.description`)}</p>
      <p className="account-intro-note">{t('intro.note')}</p>
    </section>
    <section className="account-form-region" aria-labelledby="auth-heading">
      <form ref={form} onSubmit={submit} noValidate className="account-form" aria-busy={pending}>
        <h2 id="auth-heading">{t(`${mode}.title`)}</h2>
        <div className="account-field">
          <label htmlFor="email">{t('email')}</label>
          <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={320}
            value={email} onChange={e => setEmail(e.target.value)} aria-invalid={Boolean(fields.email)} aria-describedby={fields.email ? 'email-error' : undefined} />
          {fields.email && <p id="email-error" className="field-error">{t(`errors.${fields.email}`)}</p>}
        </div>
        <div className="account-field">
          <label htmlFor="password">{t('password')}</label>
          <div className="password-control">
            <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required
              value={password} onChange={e => setPassword(e.target.value)} aria-invalid={Boolean(fields.password)} aria-describedby={`password-hint${fields.password ? ' password-error' : ''}`} />
            <button type="button" aria-label={t(visible ? 'hidePassword' : 'showPassword')} aria-controls="password" aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
            </button>
          </div>
          <p id="password-hint" className="field-hint">{t('passwordHint')}</p>
          {fields.password && <p id="password-error" className="field-error">{t(`errors.${fields.password}`)}</p>}
        </div>
        <div className="form-message" aria-live="polite" aria-atomic="true">{error && <p className="field-error">{t(`errors.${error}`, { defaultValue: t('errors.request_failed') })}</p>}</div>
        <Button type="submit" disabled={pending}>{t(pending ? 'working' : `${mode}.action`)}<ArrowUpRight aria-hidden="true" /></Button>
        <p className="account-alternative">{t(`${mode}.alternative`)} <Link to={mode === 'register' ? '/login' : '/register'}>{t(mode === 'register' ? 'login.title' : 'register.title')}</Link></p>
      </form>
    </section>
  </div>
}
