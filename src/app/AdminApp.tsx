import { useRoutes, type RouteObject } from 'react-router'
import { AdminLayout } from '../layouts/AdminLayout'
import { AdminCommonDefectPage, AdminCommonPage, AdminDefectPage, AdminDefectsPage } from '../pages/admin/AdminDefectPages'
import { AdminHomePage } from '../pages/admin/AdminHomePage'
import { MembersPage } from '../pages/admin/MembersPage'
import { FloorplansPage, LogsPage, UnitsPage } from '../pages/admin/SettingsPages'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AdminReportPage } from '../pages/report/ReportPage'
import { paths } from './paths'

const under = (path: string) => path.replace(`${paths.admin}/`, '')

const routes: RouteObject[] = [
  {
    Component: AdminLayout,
    children: [
      { index: true, Component: AdminHomePage },
      { path: under(paths.adminMembers), Component: MembersPage },
      { path: under(paths.adminCommon), Component: AdminCommonPage },
      { path: under(paths.adminCommonDefect()), Component: AdminCommonDefectPage },
      { path: under(paths.adminDefects), Component: AdminDefectsPage },
      { path: under(paths.adminDefect()), Component: AdminDefectPage },
      { path: under(paths.adminUnits), Component: UnitsPage },
      { path: under(paths.adminFloorplans), Component: FloorplansPage },
      { path: under(paths.adminLogs), Component: LogsPage },
    ],
  },
  { path: under(paths.adminReports), Component: AdminReportPage },
  { path: '*', Component: NotFoundPage },
]

/** /admin 아래 화면. 별도 파일로 나뉘어 관리자 화면을 열 때만 내려받는다. */
export default function AdminApp() {
  return useRoutes(routes)
}
