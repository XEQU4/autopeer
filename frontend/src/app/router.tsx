import { createBrowserRouter } from 'react-router'
import { AppShell } from './AppShell'
import { AuthProvider } from './AuthProvider'
import { AccountGuard } from './AccountGuard'
import { AuthPage } from '@/features/auth/AuthPage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { WorkspacePage } from '@/features/workspace/WorkspacePage'
import { NewProjectPage, ProjectsPage, SavedProjectPage } from '@/features/projects/ProjectPages'
import { ProjectDraftRoutes } from '@/features/projects/ProjectDraftRoutes'
import '@/styles/account.css'
import '@/features/projects/projects.css'
import { NotFoundPage } from '@/features/shell/NotFoundPage'
import { LandingPage } from '@/features/landing/LandingPage'
import { JobsPage } from '@/features/jobs/JobsPage'
import { JobDetailPage } from '@/features/jobs/JobDetailPage'
import { SavedJobsPage } from '@/features/jobs/SavedJobsPage'

export const router = createBrowserRouter([
  {
    element: <AuthProvider><AppShell /></AuthProvider>,
    children: [
      { path: '/', element: <LandingPage /> },
      { element: <AccountGuard guest />, children: [
        { path: '/register', element: <AuthPage key="register" mode="register" /> },
        { path: '/login', element: <AuthPage key="login" mode="login" /> },
      ] },
      { element: <AccountGuard />, children: [
        { path: '/app/onboarding', element: <ProfilePage key="onboarding" onboarding /> },
        { path: '/app', element: <WorkspacePage /> },
        { path: '/app/jobs', element: <JobsPage /> },
        { path: '/app/saved-jobs', element: <SavedJobsPage /> },
        { path: '/app/jobs/:jobId', element: <JobDetailPage /> },
        { path: '/app/profile', element: <ProfilePage key="profile" /> },
        { element: <ProjectDraftRoutes />, children: [
          { path: '/app/projects', element: <ProjectsPage /> },
          { path: '/app/projects/new', element: <NewProjectPage /> },
          { path: '/app/projects/:id', element: <SavedProjectPage /> },
          { path: '/app/projects/:id/edit', element: <SavedProjectPage edit /> },
        ] },
      ] },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
