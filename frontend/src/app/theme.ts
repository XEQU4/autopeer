export type Theme = 'light' | 'dark'

const themeKey = 'autopeer-theme'

export function readTheme(): Theme {
  try { return localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light' }
  catch { return 'light' }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#141715' : '#F6F3EE')
}

export function saveTheme(theme: Theme) {
  applyTheme(theme)
  try { localStorage.setItem(themeKey, theme) }
  catch { /* The current session remains usable if storage is unavailable. */ }
}

export function isThemeStorageEvent(event: StorageEvent) {
  return event.key === themeKey || event.key === null
}
