import { Navigate, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAuth } from './auth-context'

export function AccountGuard({ guest = false }: { guest?: boolean }) {
  const { status, user, refresh } = useAuth()
  const { pathname } = useLocation()
  const { t } = useTranslation('account')
  if (status === 'loading') return <div className="account-status" role="status">{t('session.loading')}</div>
  if (status === 'error') return <section className="account-status" aria-labelledby="connection-heading">
    <h1 id="connection-heading">{t('session.heading')}</h1>
    <p role="alert">{t('session.description')}</p>
    <Button onClick={() => void refresh()}>{t('session.retry')}</Button>
  </section>
  if (guest) return user ? <Navigate replace to={user.profile.onboarding_completed ? '/app' : '/app/onboarding'} /> : <Outlet />
  if (!user) return <Navigate replace to="/login" />
  if (!user.profile.onboarding_completed && pathname !== '/app/onboarding') return <Navigate replace to="/app/onboarding" />
  if (user.profile.onboarding_completed && pathname === '/app/onboarding') return <Navigate replace to="/app" />
  return <Outlet key={user.id} />
}
