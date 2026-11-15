import { createBrowserRouter } from 'react-router'
import { AppShell } from './AppShell'
import { AuthProvider } from './AuthProvider'
import { AccountGuard } from './AccountGuard'
import { ProjectDraftRoutes } from '@/features/projects/ProjectDraftRoutes'
import '@/styles/account.css'
import '@/features/projects/projects.css'
import { NotFoundPage } from '@/features/shell/NotFoundPage'
import { LandingPage } from '@/features/landing/LandingPage'
import { LazyRoute } from './LazyRoute'

const loadAuth = () => import('@/features/auth/AuthPage').then(({ AuthPage }) => ({ default: AuthPage }))
const loadProfile = () => import('@/features/profile/ProfilePage').then(({ ProfilePage }) => ({ default: ProfilePage }))
const loadWorkspace = () => import('@/features/workspace/WorkspacePage').then(({ WorkspacePage }) => ({ default: WorkspacePage }))
const loadProjects = () => import('@/features/projects/ProjectPages').then(({ ProjectsPage }) => ({ default: ProjectsPage }))
const loadNewProject = () => import('@/features/projects/ProjectPages').then(({ NewProjectPage }) => ({ default: NewProjectPage }))
const loadSavedProject = () => import('@/features/projects/ProjectPages').then(({ SavedProjectPage }) => ({ default: SavedProjectPage }))
const loadJobs = () => import('@/features/jobs/JobsPage').then(({ JobsPage }) => ({ default: JobsPage }))
const loadJobDetail = () => import('@/features/jobs/JobDetailPage').then(({ JobDetailPage }) => ({ default: JobDetailPage }))
const loadSavedJobs = () => import('@/features/jobs/SavedJobsPage').then(({ SavedJobsPage }) => ({ default: SavedJobsPage }))

export const router = createBrowserRouter([
  {
    element: <AuthProvider><AppShell /></AuthProvider>,
    children: [
      { path: '/', element: <LandingPage /> },
      { element: <AccountGuard guest />, children: [
        { path: '/register', element: <LazyRoute key="register" load={loadAuth} pageProps={{ mode: 'register' }} /> },
        { path: '/login', element: <LazyRoute key="login" load={loadAuth} pageProps={{ mode: 'login' }} /> },
      ] },
      { element: <AccountGuard />, children: [
        { path: '/app/onboarding', element: <LazyRoute key="onboarding" load={loadProfile} pageProps={{ onboarding: true }} /> },
        { path: '/app', element: <LazyRoute key="workspace" load={loadWorkspace} pageProps={{}} /> },
        { path: '/app/jobs', element: <LazyRoute key="jobs" load={loadJobs} pageProps={{}} /> },
        { path: '/app/saved-jobs', element: <LazyRoute key="saved-jobs" load={loadSavedJobs} pageProps={{}} /> },
        { path: '/app/jobs/:jobId', element: <LazyRoute key="job-detail" load={loadJobDetail} pageProps={{}} /> },
        { path: '/app/profile', element: <LazyRoute key="profile" load={loadProfile} pageProps={{}} /> },
        { element: <ProjectDraftRoutes />, children: [
          { path: '/app/projects', element: <LazyRoute key="projects" load={loadProjects} pageProps={{}} /> },
          { path: '/app/projects/new', element: <LazyRoute key="project-new" load={loadNewProject} pageProps={{}} /> },
          { path: '/app/projects/:id', element: <LazyRoute key="project-detail" load={loadSavedProject} pageProps={{}} /> },
          { path: '/app/projects/:id/edit', element: <LazyRoute key="project-edit" load={loadSavedProject} pageProps={{ edit: true }} /> },
        ] },
      ] },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
