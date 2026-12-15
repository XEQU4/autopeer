import type { ProjectValues } from './types'

export type ExtractionInput = Pick<ProjectValues, 'title' | 'summary' | 'personal_role' | 'personal_contribution'>
export type ExtractionConfig = {
  provider: 'ollama' | 'fixture' | 'gemini'
  supported: boolean
  configuration_error: string | null
  timeout_seconds: number
  demo_project: ExtractionInput | null
}
export type Suggestion = {
  id: string
  canonical_skill: string
  category: string
  usage_context: string
  source_excerpt: string
  evidence_level: 'self_reported'
  confidence_note: string
  requires_confirmation: true
}
export type ExtractionRun = {
  id: string
  request_id: string
  project_id: string
  project_version: number
  input_snapshot: ExtractionInput
  provider: ExtractionConfig['provider']
  model: string | null
  requested_model: string
  prompt_version: string
  output_language: 'en' | 'ru'
  status: 'processing' | 'succeeded' | 'failed'
  error_code: string | null
  stale: boolean
  created_at: number
  creation_order: number
  finished_at: number | null
  deadline_at: number
  suggestions: Suggestion[]
  questions: string[]
}
export type ExtractionPage = { items: ExtractionRun[]; next_offset: number | null }
