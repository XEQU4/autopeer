// Applies the saved theme before first paint. External file so CSP can stay `script-src 'self'`.
try {
  const theme = localStorage.getItem('autopeer-theme') === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#141715' : '#F6F3EE'
} catch {
  document.documentElement.dataset.theme = 'light'
}
