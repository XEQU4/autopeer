import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, api } from '@/lib/api'
import type { User } from '@/features/profile/types'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'error'>('loading')
  const [user, setUser] = useState<User | null>(null)
  const generation = useRef({ value: 0 })
  const load = useCallback(() => {
    const current = ++generation.current.value
    return api<User>('/auth/me').then(next => {
      if (current !== generation.current.value) return
      setUser(next)
      setStatus('authenticated')
    }, error => {
      if (current !== generation.current.value) return
      setUser(null)
      setStatus(error instanceof ApiError && error.code === 'unauthenticated' ? 'unauthenticated' : 'error')
    })
  }, [])
  useEffect(() => {
    const epoch = generation.current
    const clear = () => {
      ++epoch.value
      setUser(null)
      setStatus('unauthenticated')
    }
    window.addEventListener('autopeer:unauthenticated', clear)
    void load()
    return () => {
      ++epoch.value
      window.removeEventListener('autopeer:unauthenticated', clear)
    }
  }, [load])

  return <AuthContext.Provider value={{ status, user,
    async refresh() { setStatus('loading'); await load() },
    establish(next) {
      ++generation.current.value
      setUser(next)
      setStatus('authenticated')
    },
    updateProfile(ownerId, profile) { setUser(previous => previous?.id === ownerId ? { ...previous, profile } : previous) },
    async logout() {
      if (!user) throw new ApiError('logout_state_changed')
      const ownerId = user.id
      const requestedGeneration = generation.current.value
      try { await api('/auth/logout', { method: 'POST', expectedOwnerId: ownerId, redirectOnUnauthorized: false }) }
      catch (error) {
        if (!(error instanceof ApiError && error.code === 'unauthenticated')) throw error
      }
      // A late response from an old request must not clear a newer UI session.
      if (generation.current.value !== requestedGeneration) throw new ApiError('logout_state_changed')
      ++generation.current.value
      setUser(null)
      setStatus('unauthenticated')
    },
  }}>{children}</AuthContext.Provider>
}
