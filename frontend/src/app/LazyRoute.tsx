import { Component, Suspense, lazy, useState, type ComponentType, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

function LoadingPage() {
  const { t } = useTranslation('common')
  return <p role="status">{t('routeLoading')}</p>
}

function LoadError({ retry }: { retry: () => void }) {
  const { t } = useTranslation('common')
  return <section className="account-status">
    <h1>{t('routeError.title')}</h1>
    <p role="alert">{t('routeError.description')}</p>
    <p>{t('routeError.recoveryWarning')}</p>
    <div className="form-actions">
      <Button type="button" onClick={retry}>{t('routeError.retry')}</Button>
      <Button type="button" variant="outline" onClick={() => window.location.reload()}>{t('routeError.reload')}</Button>
    </div>
  </section>
}

class RouteLoadBoundary extends Component<{ children: ReactNode; retry: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    return this.state.failed ? <LoadError retry={this.props.retry} /> : this.props.children
  }
}

export function LazyRoute<Props extends object>({ load, pageProps }: {
  load: () => Promise<{ default: ComponentType<Props> }>; pageProps: Props
}) {
  const [Page, setPage] = useState(() => lazy(load))
  const [attempt, setAttempt] = useState(0)
  function retry() {
    setPage(() => lazy(load))
    setAttempt(value => value + 1)
  }
  return <RouteLoadBoundary key={attempt} retry={retry}>
    <Suspense fallback={<LoadingPage />}><Page {...pageProps} /></Suspense>
  </RouteLoadBoundary>
}
