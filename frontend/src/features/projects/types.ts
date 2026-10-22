export const projectKinds = ['academic', 'personal', 'open_source', 'team', 'commercial', 'other'] as const
export type ProjectValues = {
  title: string
  kind: typeof projectKinds[number] | null
  summary: string
  personal_role: string
  personal_contribution: string
  start_month: string | null
  end_month: string | null
  ongoing: boolean
}
export type Project = ProjectValues & { id: string; state: 'draft'; version: number; created_at: number; updated_at: number }
export type ProjectPage = { items: Project[]; next_offset: number | null }
export const emptyProject: ProjectValues = { title: '', kind: null, summary: '', personal_role: '', personal_contribution: '', start_month: null, end_month: null, ongoing: false }
export function projectValues(project: Project): ProjectValues {
  return Object.fromEntries(Object.keys(emptyProject).map(key => [key, project[key as keyof ProjectValues]])) as ProjectValues
}
export function savedDate(timestamp: number, language: string) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp * 1000))
}
