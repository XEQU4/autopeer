export class ApiError extends Error {
  constructor(public code: string, public fields: Record<string, string> = {}) {
    super(code)
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; redirectOnUnauthorized?: boolean; timeoutMs?: number; expectedOwnerId?: string } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
      headers: {
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.expectedOwnerId === undefined ? {} : { 'X-Expected-User-ID': options.expectedOwnerId }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError('service_unavailable')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null) as { code?: string; fields?: Record<string, string> } | null
  if (!response.ok) {
    const code = response.status >= 500 ? 'service_unavailable' : data?.code ?? 'request_failed'
    if (code === 'unauthenticated' && path !== '/auth/me' && options.redirectOnUnauthorized !== false) window.dispatchEvent(new Event('autopeer:unauthenticated'))
    throw new ApiError(code, data?.fields)
  }
  if (!data) throw new ApiError('service_unavailable')
  return data as T
}
