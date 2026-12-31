import { AppShell } from '@astryxdesign/core/AppShell'
import { SideNav, SideNavHeading, SideNavItem } from '@astryxdesign/core/SideNav'
import { Outlet, useLocation } from 'react-router'
import { paths } from '../app/paths'

export function AdminLayout() {
  const { pathname } = useLocation()
  return (
    <AppShell
      contentPadding={6}
      sideNav={
        <SideNav header={<SideNavHeading heading="하자 관리" subheading="관리자" headingHref={paths.admin} />}>
          <SideNavItem label="관리자 홈" href={paths.admin} isSelected={pathname === paths.admin} />
          <SideNavItem label="입주민 화면 보기" href={paths.home} />
        </SideNav>
      }
    >
      <Outlet />
    </AppShell>
  )
}
