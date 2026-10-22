import type { ExtractionInput, ExtractionRun, Suggestion } from './extraction-types'

export type SkillReview = {
  id: string
  project_id: string
  origin: 'ai' | 'manual'
  canonical_skill: string
  category: string
  usage_context: string
  personal_use: string | null
  decision: 'pending' | 'confirmed' | 'rejected' | 'removed'
  source_version: number
  source_snapshot: ExtractionInput
  previous_sources: { source_version: number; source_snapshot: ExtractionInput; personal_use: string | null }[]
  revision: number
  reviewed_at: number
  needs_source_review: boolean
  original_suggestion: Suggestion | null
  original_run: ExtractionRun | null
}
export type ReviewPage = { items: SkillReview[]; suggestion_reviews: Record<string, string> }
export type ReviewAction = 'confirm' | 'edit' | 'reject' | 'restore' | 'remove' | 'manual' | 'revalidate'
export type ReviewTarget = { review?: SkillReview; suggestion?: Suggestion; run?: ExtractionRun }
export type ReviewValues = { canonical_skill: string; category: string; usage_context: string; personal_use: string }
