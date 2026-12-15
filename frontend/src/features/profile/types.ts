export const roles = [
  'backend_intern', 'frontend_intern', 'qa_intern', 'data_analyst_intern',
  'soc_analyst_intern', 'junior_security_analyst', 'fullstack_intern',
  'mobile_developer_intern', 'devops_intern', 'data_engineer_intern',
  'ui_ux_designer_intern', 'business_analyst_intern',
] as const
export const cities = ['astana', 'almaty', 'shymkent', 'karaganda', 'aktobe', 'other'] as const
export const workPreferences = ['remote', 'hybrid', 'on_site', 'flexible'] as const
export type Profile = {
  display_name: string
  target_roles: (typeof roles[number])[]
  city: typeof cities[number] | null
  work_preference: typeof workPreferences[number] | null
  onboarding_completed: boolean
}
export type User = { id: string; email: string; profile: Profile }
