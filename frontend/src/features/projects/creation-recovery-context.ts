import { createContext } from 'react'
import type { Project, ProjectValues } from './types'

export type RecoveredCreation = { ownerId: string; project: Project; values: ProjectValues }

// Private text stays in memory only, across the new-project → editor transition.
export const CreationRecoveryContext = createContext<{
  draft: RecoveredCreation | null
  remember: (draft: RecoveredCreation) => void
  consume: (projectId: string) => void
} | null>(null)
