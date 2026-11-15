import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/app/auth-context'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { selectLanguage } from '@/i18n'
import { passwordError } from '@/features/auth/password'
import { withAuthLock } from '@/features/auth/auth-lock'
import type { User } from '@/features/profile/types'
import { ProjectDialog } from './ProjectDialog'

type RecoveryProps = {
  onClose: () => void; onRecovered?: () => void; description?: string
  showLanguageSwitcher?: boolean; focusReturn?: () => HTMLElement | null
}

export function SessionRecovery(props: RecoveryProps) {
  const { user } = useAuth()
  return user && <RecoveryDialog key={user.id} {...props} owner={user} />
}

function RecoveryDialog({ owner, onClose, onRecovered, description, showLanguageSwitcher, focusReturn }: RecoveryProps & { owner: User }) {
  const { t, i18n } = useTranslation(['projects', 'account', 'common'])
  const { establish } = useAuth()
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const lifetime = useRef({ active: false, epoch: 0 })
  useEffect(() => {
    const scope = lifetime.current
    scope.active = true
    ++scope.epoch
    return () => { scope.active = false; ++scope.epoch }
  }, [])
  async function login(event: FormEvent) {
    event.preventDefault()
    const scope = lifetime.current
    if (!scope.active || busy.current) return
    const passwordIssue = passwordError(password)
    if (passwordIssue) { setError(passwordIssue); return }
    const epoch = scope.epoch
    const current = () => scope.active && epoch === scope.epoch
    busy.current = true; setPending(true); setError('')
    try {
      await withAuthLock(async () => {
        if (!current()) return
        const account = await api<User>('/auth/login', { method: 'POST', body: { email: owner.email, password }, redirectOnUnauthorized: false })
        if (!current()) return
        establish(account)
        // A different authenticated owner gets a fresh private editing context;
        // it must never receive the old owner's recovery callback.
        if (account.id !== owner.id) return
        onRecovered?.()
        onClose()
      })
    } catch (error) {
      if (current()) setError(error instanceof ApiError ? error.fields.password ?? error.code : 'service_unavailable')
    } finally {
      if (current()) { busy.current = false; setPending(false) }
    }
  }
  return <ProjectDialog title={t('session.title')} onCancel={onClose} busy={pending} focusReturn={focusReturn}>
    {showLanguageSwitcher && <div className="language-switcher" role="group" aria-label={t('common:language')}>
      {(['en', 'ru'] as const).map(language => <button key={language} type="button" lang={language} aria-pressed={i18n.resolvedLanguage === language} onClick={() => selectLanguage(language)}>{t(`common:languageNames.${language}`)}</button>)}
    </div>}
    <p>{description ?? t('session.description')}</p>
    <form onSubmit={event => void login(event)} className="project-dialog-form">
      <div className="account-field"><label htmlFor="recovery-email">{t('account:email')}</label><input id="recovery-email" type="email" autoComplete="username" value={owner.email} readOnly /></div>
      <div className="account-field"><label htmlFor="recovery-password">{t('account:password')}</label><input id="recovery-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} disabled={pending} required aria-invalid={error === 'invalid_password' || error === 'password_whitespace'} aria-describedby={error ? 'recovery-error' : undefined} /></div>
      {error && <p id="recovery-error" role="alert" className="field-error">{t(`account:errors.${error}`, { defaultValue: t('account:errors.request_failed') })}</p>}
      <div className="form-actions"><Button type="button" variant="outline" data-dialog-cancel disabled={pending} onClick={onClose}>{t('cancel')}</Button><Button disabled={pending}>{t(pending ? 'session.pending' : 'session.action')}</Button></div>
    </form>
  </ProjectDialog>
}
