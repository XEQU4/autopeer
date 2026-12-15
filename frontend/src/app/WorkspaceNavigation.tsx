import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

type Props = { onboardingCompleted: boolean; loggingOut: boolean; onLogout: () => void; languageSwitcher: ReactNode }
// Keep this exact boundary synchronized with the workspace header in account.css.
const mobileQuery = '(width < 1100px)'

export function WorkspaceNavigation({ onboardingCompleted, loggingOut, onLogout, languageSwitcher }: Props) {
  const { t } = useTranslation(['common', 'account', 'projects', 'jobs'])
  const { pathname } = useLocation()
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches)
  const [expanded, setExpanded] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)
  const resizeFocus = useRef<'toggle' | 'link' | 'en' | 'ru' | 'theme' | null>(null)
  const destinations = [
    { path: '/app', label: t('account:nav.workspace'), end: true },
    ...(onboardingCompleted ? [
      { path: '/app/projects', label: t('projects:title') },
      { path: '/app/jobs', label: t('jobs:nav') },
      { path: '/app/saved-jobs', label: t('jobs:bookmarks.nav') },
      { path: '/app/profile', label: t('account:nav.profile') },
    ] : []),
  ]
  const current = destinations.find(item => item.end ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`))
  const currentLabel = current?.label ?? (pathname === '/app/onboarding' ? t('account:titles.onboarding') : t('notFound.title'))

  useEffect(() => {
    const query = window.matchMedia(mobileQuery)
    const change = (event: MediaQueryListEvent) => {
      const focused = document.activeElement
      resizeFocus.current = event.matches && navigation.current?.contains(focused) ? 'toggle'
        : !event.matches && focused === toggle.current ? 'link'
        : focused?.matches('.language-switcher button[lang="en"]') ? 'en'
        : focused?.matches('.language-switcher button[lang="ru"]') ? 'ru'
        : focused?.matches('.theme-toggle') ? 'theme' : null
      setExpanded(false)
      setMobile(event.matches)
    }
    query.addEventListener('change', change)
    return () => { query.removeEventListener('change', change); resizeFocus.current = null }
  }, [])

  useLayoutEffect(() => {
    if (resizeFocus.current === 'toggle') toggle.current?.focus()
    if (resizeFocus.current === 'link') (navigation.current?.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ?? navigation.current?.querySelector('a'))?.focus()
    if (resizeFocus.current === 'en' || resizeFocus.current === 'ru') navigation.current?.closest('header')?.querySelector<HTMLButtonElement>(`.language-switcher button[lang="${resizeFocus.current}"]`)?.focus()
    if (resizeFocus.current === 'theme') navigation.current?.closest('header')?.querySelector<HTMLButtonElement>('.theme-toggle')?.focus()
    resizeFocus.current = null
  }, [mobile])

  useEffect(() => {
    if (!mobile || !expanded) return
    const header = navigation.current?.closest('header')
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setExpanded(false)
      toggle.current?.focus()
    }
    // Includes the still-visible branding/language controls, without taking
    // Escape away from dialogs or editors elsewhere on the page.
    header?.addEventListener('keydown', escape)
    return () => header?.removeEventListener('keydown', escape)
  }, [mobile, expanded])

  function close() {
    setExpanded(false)
    toggle.current?.focus()
  }

  return <>
    {mobile && languageSwitcher}
    <div className="workspace-navigation" data-mobile={mobile}>
    <div className="workspace-nav-bar">
      <span className="workspace-current">{currentLabel}</span>
      <Button ref={toggle} variant="outline" className="workspace-nav-toggle" aria-label={t(expanded ? 'navigation.close' : 'navigation.open')} aria-expanded={mobile && expanded} aria-controls="workspace-navigation" onClick={() => setExpanded(value => !value)}>
        {expanded ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}{t('navigation.toggle')}
      </Button>
    </div>
    <nav id="workspace-navigation" ref={navigation} aria-label={t('navLabel')} hidden={mobile && !expanded}>
      {destinations.map(item => <NavLink key={item.path} end={item.end} to={item.path} onClick={event => {
        // Completed route changes remount only this navigation, never the page.
        // Same-route selection also closes; modified clicks keep normal link behavior.
        if (mobile && pathname === item.path && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) close()
      }}>{item.label}</NavLink>)}
      <button className="account-nav-logout" type="button" disabled={loggingOut} onClick={onLogout}>{t(loggingOut ? 'account:nav.loggingOut' : 'account:nav.logout')}</button>
    </nav>
    </div>
    {!mobile && languageSwitcher}
  </>
}
