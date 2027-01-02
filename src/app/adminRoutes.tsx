import type { RouteObject } from 'react-router'
import { RequireArea } from '../auth/RequireArea'
import { AdminLayout } from '../layouts/AdminLayout'
import { AdminCommonDefectPage, AdminCommonPage, AdminDefectPage, AdminDefectsPage } from '../pages/admin/AdminDefectPages'
import { AdminHomePage } from '../pages/admin/AdminHomePage'
import { ContactsAdminPage } from '../pages/admin/ContactsAdminPage'
import { MembersPage } from '../pages/admin/MembersPage'
import { FloorplansPage, LogsPage, UnitsPage } from '../pages/admin/SettingsPages'
import { StatsPage } from '../pages/admin/StatsPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AdminReportPage } from '../pages/report/ReportPage'
import { paths } from './paths'

const under = (path: string) => path.replace(`${paths.admin}/`, '')

/** /admin 아래 화면 */
export const adminRoutes: RouteObject[] = [
  {
    Component: AdminLayout,
    children: [
      { index: true, Component: AdminHomePage },
      { path: under(paths.adminMembers), Component: MembersPage },
      { path: under(paths.adminCommon), Component: AdminCommonPage },
      { path: under(paths.adminCommonDefect()), Component: AdminCommonDefectPage },
      { path: under(paths.adminUnits), Component: UnitsPage },
      { path: under(paths.adminContacts), Component: ContactsAdminPage },
      {
        element: <RequireArea area="superAdmin" />,
        children: [
          { path: under(paths.adminStats), Component: StatsPage },
          { path: under(paths.adminDefects), Component: AdminDefectsPage },
          { path: under(paths.adminDefect()), Component: AdminDefectPage },
          { path: under(paths.adminFloorplans), Component: FloorplansPage },
          { path: under(paths.adminLogs), Component: LogsPage },
        ],
      },
    ],
  },
  { element: <RequireArea area="superAdmin" />, children: [{ path: under(paths.adminReports), Component: AdminReportPage }] },
  { path: '*', Component: NotFoundPage },
]
