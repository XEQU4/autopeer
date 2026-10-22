import { useCallback, useState } from 'react'
import { Outlet } from 'react-router'
import { useAuth } from '@/app/auth-context'
import { CreationRecoveryContext, type RecoveredCreation } from './creation-recovery-context'

export function ProjectDraftRoutes() {
  const { user } = useAuth()
  return user ? <OwnerDraftRoutes key={user.id} /> : null
}

function OwnerDraftRoutes() {
  const [draft, remember] = useState<RecoveredCreation | null>(null)
  const consume = useCallback((id: string) => {
    remember(current => current?.project.id === id ? null : current)
  }, [])
  return <CreationRecoveryContext.Provider value={{ draft, remember, consume }}><Outlet /></CreationRecoveryContext.Provider>
}
