import { lazy, Suspense } from 'react'
import type { RouteObject } from 'react-router'
import { RequireArea } from '../auth/RequireArea'
import { ResidentLayout } from '../layouts/ResidentLayout'
import { LoginPage } from '../pages/LoginPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoading } from '../pages/PageLoading'
import { PendingPage } from '../pages/PendingPage'
import { ResidentHomePage } from '../pages/resident/ResidentHomePage'
import { paths } from './paths'

const AdminApp = lazy(() => import('./AdminApp'))

export const routes: RouteObject[] = [
  {
    element: <RequireArea area="guest" />,
    children: [{ path: paths.login, Component: LoginPage }],
  },
  {
    element: <RequireArea area="pending" />,
    children: [{ path: paths.pending, Component: PendingPage }],
  },
  {
    element: <RequireArea area="resident" />,
    children: [
      { Component: ResidentLayout, children: [{ path: paths.home, Component: ResidentHomePage }] },
    ],
  },
  {
    element: <RequireArea area="admin" />,
    children: [
      {
        path: `${paths.admin}/*`,
        element: (
          <Suspense fallback={<PageLoading />}>
            <AdminApp />
          </Suspense>
        ),
      },
    ],
  },
  { path: '*', Component: NotFoundPage },
]
