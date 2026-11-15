import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Moon, Sun } from 'lucide-react'
import { selectLanguage } from '@/i18n'
import { ApiError } from '@/lib/api'
import { useAuth, useLandingEntry } from './auth-context'
import { applyTheme, isThemeStorageEvent, readTheme, saveTheme } from './theme'
import { WorkspaceNavigation } from './WorkspaceNavigation'

export function AppShell() {
  const { t, i18n } = useTranslation(['common', 'landing', 'account', 'projects', 'jobs'])
  const { user, logout } = useAuth()
  const entry = useLandingEntry()
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [theme, setTheme] = useState(readTheme)
  const { pathname, hash } = useLocation()
  const isLanding = pathname === '/'
  const isAccount = ['/register', '/login', '/app', '/app/profile', '/app/onboarding', '/app/saved-jobs'].includes(pathname) || pathname.startsWith('/app/projects') || pathname.startsWith('/app/jobs')
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const navigate = useNavigate()
  const requestedAnchor = useRef<string | null>(null)

  useEffect(() => {
    const syncTheme = (event: StorageEvent) => {
      if (!isThemeStorageEvent(event)) return
      const next = readTheme()
      applyTheme(next)
      setTheme(next)
    }
    window.addEventListener('storage', syncTheme)
    return () => window.removeEventListener('storage', syncTheme)
  }, [])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    saveTheme(next)
    setTheme(next)
  }

  async function signOut() {
    if (loggingOut) return
    if (!window.dispatchEvent(new Event('autopeer:before-logout', { cancelable: true }))) return
    setLoggingOut(true)
    setLogoutError('')
    try { await logout() }
    catch (error) {
      setLogoutError(error instanceof ApiError ? error.code : 'service_unavailable')
      window.dispatchEvent(new Event('autopeer:logout-failed'))
    }
    finally { setLoggingOut(false) }
  }

  function followSection(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const nextHash = event.currentTarget.hash
    const target = document.getElementById(nextHash.slice(1))
    if (!target) return
    event.preventDefault()
    if (hash === nextHash) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      })
    } else {
      requestedAnchor.current = nextHash
      navigate({ pathname: '/', hash: nextHash }, { preventScrollReset: true })
    }
  }

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage ?? 'en'
    const route = pathname.replace(/\/+$/, '') || '/'
    const titles: Record<string, string> = { '/register': 'register', '/login': 'login', '/app/onboarding': 'onboarding', '/app': 'workspace', '/app/profile': 'profile' }
    const title = route === '/app/saved-jobs' ? t('jobs:bookmarks.title') : route.startsWith('/app/jobs') ? t(route === '/app/jobs' ? 'jobs:title' : 'jobs:detailTitle') : route.startsWith('/app/projects') ? t(route === '/app/projects/new' ? 'projects:add' : route.endsWith('/edit') ? 'projects:editTitle' : route === '/app/projects' ? 'projects:title' : 'projects:privateDraft') : route === '/' ? t('landing:title') : titles[route] ? t(`account:titles.${titles[route]}`) : t('notFound.title')
    document.title = `${title} · ${t('brand')}`
  }, [i18n.resolvedLanguage, pathname, t])

  useEffect(() => {
    if (previousPath.current !== pathname) {
      main.current?.focus()
      previousPath.current = pathname
    }
  }, [pathname])

  useEffect(() => {
    if (!hash) return
    let cancelled = false
    // On a direct hash URL the browser can scroll before React mounts the target.
    // Wait for local fonts so the final section position is stable.
    void document.fonts.ready.then(() => {
      if (cancelled) return
      const target = document.getElementById(hash.slice(1))
      const smooth = isLanding && requestedAnchor.current === hash
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      requestedAnchor.current = null
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' })
    })
    return () => { cancelled = true }
  }, [pathname, hash, isLanding])

  const headerControls = <><div className="language-switcher" role="group" aria-label={t('language')}>
    <button type="button" lang="en" aria-pressed={i18n.resolvedLanguage === 'en'} onClick={() => selectLanguage('en')}>{t('languageNames.en')}</button>
    <button type="button" lang="ru" aria-pressed={i18n.resolvedLanguage === 'ru'} onClick={() => selectLanguage('ru')}>{t('languageNames.ru')}</button>
  </div><button type="button" className="theme-toggle" aria-label={t('theme.toggle')} aria-pressed={theme === 'dark'} title={t('theme.toggle')} onClick={toggleTheme}>{theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}</button></>

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">{t('skip')}</a>
      <header className={`site-header${isLanding ? ' landing-header' : ' account-header'}${!isLanding && user ? ' workspace-header' : ''}`}>
        <div className="container header-inner">
          <NavLink className="wordmark" to="/" aria-label={t('homeLabel')}>{t('brand')}</NavLink>
          {!isLanding && user ? <WorkspaceNavigation key={`${user.id}:${pathname}`} onboardingCompleted={user.profile.onboarding_completed} loggingOut={loggingOut} onLogout={() => void signOut()} languageSwitcher={headerControls} /> : <nav aria-label={t('navLabel')}>
            {isLanding ? (
              <>
                <a href="#how-it-works" onClick={followSection}>{t('landing:nav.how')}</a>
                <a href="#example-match" onClick={followSection}>{t('landing:nav.match')}</a>
                <span className="landing-account-entry">
                  {entry.kind === 'loading' ? <span role="status">{t('landing:entry.loading.header')}</span>
                    : entry.kind === 'error' ? <button type="button" onClick={() => void entry.refresh()}>{t('landing:entry.error.header')}</button>
                    : <NavLink to={entry.headerDestination}>{t(`landing:entry.${entry.kind}.header`)}</NavLink>}
                  {['guest', 'setup', 'ready', 'loading', 'error'].map(kind => <span className="entry-reserve" aria-hidden="true" key={kind}>{t(`landing:entry.${kind}.header`)}</span>)}
                </span>
              </>
            ) : (
              <>
                <NavLink end to="/">{t('account:nav.home')}</NavLink>
              </>
            )}
          </nav>}
          {(isLanding || !user) && headerControls}
        </div>
        {logoutError && <p className="container account-nav-error" role="alert">{t(logoutError === 'account_changed' ? 'account:logout.accountChanged' : logoutError === 'service_unavailable' || logoutError === 'logout_state_changed' ? 'account:logout.outcomeUnknown' : 'account:logout.failed')}</p>}
      </header>
      <main id="main" ref={main} tabIndex={-1} className={`container main-content${isLanding ? ' landing-main' : isAccount ? ' account-main' : ''}`}>
        <Outlet />
      </main>
      <footer className="container site-footer">
        <p>{isLanding ? t('landing:footer.tagline') : t('account:footer')}</p>
        <span>{isLanding ? t('landing:footer.preview') : t('account:preview')}</span>
      </footer>
    </div>
  )
}
