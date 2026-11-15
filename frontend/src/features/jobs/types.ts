export type TextVariants = { en?: string; ru?: string }
export const jobRoles = ['backend', 'frontend', 'qa', 'data_analysis', 'soc', 'security', 'devops', 'general_it', 'unknown'] as const
export type JobStatus = 'active' | 'stale' | 'expired' | 'removed'
export type Requirement = { text: TextVariants; kind: 'tool' | 'unknown'; skill: string | null }
export type Job = {
  id: string; title: TextVariants; employer: TextVariants; description: TextVariants
  role: typeof jobRoles[number]; level: 'intern' | 'junior' | 'unknown'; location: TextVariants
  arrangement: 'on_site' | 'hybrid' | 'remote' | 'unknown'; employment_type: 'internship' | 'part_time' | 'full_time' | 'unknown'
  required: Requirement[]; preferred: Requirement[]; nontechnical: TextVariants[]
  is_demo: boolean; source_name: TextVariants; source_url: string | null
  prepared_at: string | null; published_at: string | null; last_checked_at: string | null; expires_at: string | null
  status: JobStatus; effective_status: JobStatus
  freshness_reason: 'demo' | 'checked' | 'not_checked' | 'check_outdated' | 'operator' | 'expired_date'
}
export type Evidence = {
  claim_id: string; project_id: string; project_title: string; source_version: number
  usage_context: string; source_text: string; source_kind: 'manual' | 'corrected' | 'ai'
  evidence_level: 'self_reported'; fixture: boolean
}
export type RequirementMatch = Requirement & { state: 'matched' | 'not_found' | 'unknown' | 'partially_related'; sources: Evidence[] }
export type Coverage = { matched: number; listed_tools: number; unknown: number }
export type Comparison = { required: RequirementMatch[]; preferred: RequirementMatch[]; required_coverage: Coverage; preferred_coverage: Coverage }
export type JobCardData = { job: Job; saved: boolean; required_coverage: Coverage; preferred_coverage: Coverage }
export type Catalog = { items: JobCardData[]; total_available: number; eligible_skill_count: number }
export type JobDetailData = { job: Job; saved: boolean; comparison: Comparison; eligible_skill_count: number }
export type SavedItem = { job_id: string; saved_at: number; is_demo: boolean; vacancy: JobCardData | null }
export type SavedPageData = { items: SavedItem[]; eligible_skill_count: number }
export function bookmarkDate(value: number, language: string) { return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value * 1000)) }
export function localText(value: TextVariants, language: string) { return value[language === 'ru' ? 'ru' : 'en'] ?? value.en ?? value.ru ?? '' }
export function jobDate(value: string, language: string) { return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`)) }
