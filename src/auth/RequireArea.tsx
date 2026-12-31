import { Navigate, Outlet } from 'react-router'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoading } from '../pages/PageLoading'
import { resolveAccess, type Area } from './access'
import { useSession } from './SessionContext'

export function RequireArea({ area }: { area: Area }) {
  const access = resolveAccess(useSession(), area)
  if (access.kind === 'loading') return <PageLoading />
  if (access.kind === 'notFound') return <NotFoundPage />
  if (access.kind === 'redirect') return <Navigate to={access.to} replace />
  return <Outlet />
}
