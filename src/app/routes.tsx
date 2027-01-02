import { Suspense } from 'react'
import type { RouteObject } from 'react-router'
import { RequireArea } from '../auth/RequireArea'
import { ResidentLayout } from '../layouts/ResidentLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { NewPasswordPage } from '../pages/auth/NewPasswordPage'
import { PendingPage } from '../pages/auth/PendingPage'
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage'
import { QuickSignupPage } from '../pages/auth/QuickSignupPage'
import { SignupMethodPage } from '../pages/auth/SignupMethodPage'
import { SignupPage } from '../pages/auth/SignupPage'
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage'
import { PrivacyPage } from '../pages/PrivacyPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoading } from '../pages/PageLoading'
import { UnitReportPage } from '../pages/report/ReportPage'
import { CommonPage, MyPostsPage, TypePage } from '../pages/resident/CommonPages'
import { CommonDefectPage, UnitDefectPage } from '../pages/resident/DefectDetailPages'
import { EditCommonDefectPage, EditUnitDefectPage, NewCommonDefectPage, NewDefectFromPhotosPage, NewTypeDefectPage, NewUnitDefectPage } from '../pages/resident/DefectFormPages'
import { ContactsPage } from '../pages/resident/ContactsPage'
import { DeletedPage } from '../pages/resident/DeletedPage'
import { DefectsPage } from '../pages/resident/DefectsPage'
import { FloorplanPage } from '../pages/resident/FloorplanPage'
import { MePage } from '../pages/resident/MePage'
import { PhotosPage } from '../pages/resident/PhotosPage'
import { MoveInGuidePage } from '../pages/resident/MoveInGuidePage'
import { ResidentHomePage } from '../pages/resident/ResidentHomePage'
import { lazyPage } from './lazyPage'
import { paths } from './paths'
import { RouteShell } from './RouteShell'

const AdminApp = lazyPage(() => import('./AdminApp'))

export const routes: RouteObject[] = [
  {
    Component: RouteShell,
    children: [
      {
        element: <RequireArea area="guest" />,
        children: [
          { path: paths.login, Component: LoginPage },
          { path: paths.signup, Component: SignupMethodPage },
          { path: paths.signupQuick, Component: QuickSignupPage },
          { path: paths.signupEmail, Component: SignupPage },
          { path: paths.resetPassword, Component: ResetPasswordPage },
        ],
      },
      { element: <RequireArea area="verify" />, children: [{ path: paths.verifyEmail, Component: VerifyEmailPage }] },
      { element: <RequireArea area="password" />, children: [{ path: paths.newPassword, Component: NewPasswordPage }] },
      { element: <RequireArea area="pending" />, children: [{ path: paths.pending, Component: PendingPage }] },
      {
        element: <RequireArea area="resident" />,
        children: [
          {
            Component: ResidentLayout,
            children: [
              { path: paths.home, Component: ResidentHomePage },
              { path: paths.defects, Component: DefectsPage },
              { path: paths.defectNew, Component: NewUnitDefectPage },
              { path: paths.defectPhotos, Component: PhotosPage },
              { path: paths.defectPhotosNew, Component: NewDefectFromPhotosPage },
              { path: paths.defectsDeleted, Component: DeletedPage },
              { path: paths.defect(), Component: UnitDefectPage },
              { path: paths.defectEdit(), Component: EditUnitDefectPage },
              { path: paths.floorplan, Component: FloorplanPage },
              { path: paths.common, Component: CommonPage },
              { path: paths.commonNew, Component: NewCommonDefectPage },
              { path: paths.commonMine, Component: MyPostsPage },
              { path: paths.commonType, Component: TypePage },
              { path: paths.commonTypeNew, Component: NewTypeDefectPage },
              { path: paths.commonDefect(), Component: CommonDefectPage },
              { path: paths.commonEdit(), Component: EditCommonDefectPage },
              { path: paths.contacts, Component: ContactsPage },
              { path: paths.moveInGuide, Component: MoveInGuidePage },
              { path: paths.me, Component: MePage },
            ],
          },
          { path: paths.report, Component: UnitReportPage },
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
      // 로그인하지 않아도, 가입한 뒤에도 볼 수 있다.
      { path: paths.privacy, Component: PrivacyPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]
