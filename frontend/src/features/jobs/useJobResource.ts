import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/app/auth-context'

export function useJobResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0)
  const { user } = useAuth()
  const ownerId = user?.id
  const key = `${ownerId ?? ''}:${path}`
  const generation = useRef(0)
  const loading = useRef(false)
  const lockedOwner = useRef<string | null>(null)
  const [changedOwner, setChangedOwner] = useState<string | null>(null)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  useEffect(() => {
    if (!ownerId) return
    const requestOwner = ownerId
    let active = true
    function load() {
      if (lockedOwner.current === requestOwner) return
      const request = ++generation.current
      loading.current = true
      // Hide the previous account-specific result while its session is rechecked.
      setResult({ key })
      void api<T>(path, { expectedOwnerId: requestOwner, redirectOnUnauthorized: false }).then(data => {
        if (active && lockedOwner.current !== requestOwner && request === generation.current) {
          loading.current = false
          setResult({ key, data })
        }
      }, failure => {
        if (!active) return
        const error = failure instanceof ApiError ? failure.code : 'service_unavailable'
        if (error === 'account_changed') {
          // Lock until a deliberate reload, including if another request finishes later.
          lockedOwner.current = requestOwner
          loading.current = false
          ++generation.current
          setChangedOwner(requestOwner)
          setResult({ key, error })
        } else if (request === generation.current && lockedOwner.current !== requestOwner) {
          loading.current = false
          setResult({ key, error })
        }
      })
    }
    function visible() { if (document.visibilityState === 'visible') load() }
    load()
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', visible)
    return () => { active = false; loading.current = false; window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visible) }
  }, [path, key, attempt, ownerId])
  const accountChanged = Boolean(ownerId && changedOwner === ownerId)
  return {
    data: !accountChanged && result.key === key ? result.data : undefined,
    error: accountChanged ? 'account_changed' : result.key === key ? result.error : undefined,
    retry: () => { ++generation.current; setResult({ key: '' }); setAttempt(current => current + 1) },
    update: (change: (data: T) => T) => {
      if (!ownerId || lockedOwner.current === ownerId) return
      ++generation.current
      if (loading.current) {
        // A read started before this write may be stale; repeat it after the write.
        loading.current = false
        setAttempt(current => current + 1)
      } else setResult(current => current.key === key && current.data ? { key, data: change(current.data) } : current)
    },
  }
}
