import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/app/auth-context'

export function useJobResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0)
  const { user } = useAuth()
  const key = `${user?.id ?? ''}:${path}`
  const generation = useRef(0)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  useEffect(() => {
    let active = true
    function load() {
      const request = ++generation.current
      void api<T>(path).then(data => {
        if (active && request === generation.current) setResult({ key, data })
      }, failure => {
        if (active && request === generation.current) setResult({ key, error: failure instanceof ApiError ? failure.code : 'service_unavailable' })
      })
    }
    function visible() { if (document.visibilityState === 'visible') load() }
    load()
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', visible)
    return () => { active = false; window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visible) }
  }, [path, key, attempt])
  return {
    data: result.key === key ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    retry: () => { ++generation.current; setResult({ key: '' }); setAttempt(current => current + 1) },
    update: (change: (data: T) => T) => {
      ++generation.current
      setResult(current => current.key === key && current.data ? { key, data: change(current.data) } : current)
    },
  }
}
