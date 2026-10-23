import { createContext, useContext } from 'react'
import type { Profile, User } from '@/features/profile/types'

type AuthContextValue = {
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error'
  user: User | null
  refresh: () => Promise<void>
  establish: (user: User) => void
  updateProfile: (ownerId: string, profile: Profile) => void
  logout: () => Promise<void>
}
export const AuthContext = createContext<AuthContextValue | null>(null)
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider required')
  return context
}

// Derived presentation only: public and private routes share the same session state.
export function useLandingEntry() {
  const { status, user, refresh } = useAuth()
  const kind = status === 'authenticated' && user
    ? user.profile.onboarding_completed ? 'ready' : 'setup'
    : status === 'unauthenticated' ? 'guest' : status === 'error' ? 'error' : 'loading'
  const destination = kind === 'ready' ? '/app' : kind === 'setup' ? '/app/onboarding' : '/register'
  return { kind, destination, headerDestination: kind === 'guest' ? '/login' : destination, refresh }
}
