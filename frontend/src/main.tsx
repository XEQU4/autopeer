import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import '@/i18n'
import '@/styles/index.css'
import { router } from '@/app/router'
import { applyTheme, readTheme } from '@/app/theme'

applyTheme(readTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode><RouterProvider router={router} /></StrictMode>,
)
