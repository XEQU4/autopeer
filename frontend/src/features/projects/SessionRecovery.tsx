import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/app/auth-context'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import type { User } from '@/features/profile/types'
import { ProjectDialog } from './ProjectDialog'

export function SessionRecovery({ onClose, onRecovered }: { onClose: () => void; onRecovered?: () => void }) {
  const { t } = useTranslation(['projects', 'account'])
  const { user, establish } = useAuth()
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  async function login(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    busy.current = true; setPending(true); setError('')
    try {
      const account = await api<User>('/auth/login', { method: 'POST', body: { email: user!.email, password }, redirectOnUnauthorized: false })
      establish(account)
      onRecovered?.()
      onClose()
    } catch (error) { setError(error instanceof ApiError ? error.code : 'service_unavailable') }
    finally { busy.current = false; setPending(false) }
  }
  return <ProjectDialog title={t('session.title')} onCancel={onClose} busy={pending}>
    <p>{t('session.description')}</p>
    <form onSubmit={event => void login(event)} className="project-dialog-form">
      <div className="account-field"><label htmlFor="recovery-email">{t('account:email')}</label><input id="recovery-email" type="email" autoComplete="username" value={user!.email} readOnly /></div>
      <div className="account-field"><label htmlFor="recovery-password">{t('account:password')}</label><input id="recovery-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} disabled={pending} required /></div>
      {error && <p role="alert" className="field-error">{t(`account:errors.${error}`, { defaultValue: t('account:errors.request_failed') })}</p>}
      <div className="form-actions"><Button type="button" variant="outline" data-dialog-cancel disabled={pending} onClick={onClose}>{t('cancel')}</Button><Button disabled={pending}>{t(pending ? 'session.pending' : 'session.action')}</Button></div>
    </form>
  </ProjectDialog>
}
