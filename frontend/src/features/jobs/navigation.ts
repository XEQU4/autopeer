// Only these internal destinations are accepted; never navigate to a supplied URL.
export function jobBackTarget(search: string) {
  const params = new URLSearchParams(search)
  if (params.get('from') === 'saved') return '/app/saved-jobs'
  const filters = new URLSearchParams()
  for (const key of ['q', 'role']) {
    const value = params.get(key)
    if (value) filters.set(key, value)
  }
  for (const key of ['fit_preferences', 'has_matching_skill']) {
    if (params.get(key) === 'true') filters.set(key, 'true')
  }
  return `/app/jobs${filters.size ? `?${filters}` : ''}`
}
