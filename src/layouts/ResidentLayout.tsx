import { AppShell } from '@astryxdesign/core/AppShell'
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav'
import { Outlet } from 'react-router'
import { paths } from '../app/paths'

export function ResidentLayout() {
  return (
    <AppShell
      contentPadding={4}
      topNav={<TopNav label="입주민 메뉴" heading={<TopNavHeading heading="하자 관리" headingHref={paths.home} />} />}
    >
      <Outlet />
    </AppShell>
  )
}
