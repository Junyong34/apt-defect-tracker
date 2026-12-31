import { AppShell } from '@astryxdesign/core/AppShell'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { Building2, ChartColumn, ClipboardList, FileText, History, House, Map, UsersRound, Warehouse } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'
import { useAuth, useQuery } from '../api/context'
import symbol from '../assets/symbol.svg'
import { paths } from '../app/paths'
import { useCanOpen } from '../auth/useCanOpen'
import { useAction } from '../components/useAction'

const items = [
  { label: '관리자 홈', href: paths.admin, icon: House },
  { label: '회원', href: paths.adminMembers, icon: UsersRound, count: 'waitingMembers' },
  { label: '공용부 하자', href: paths.adminCommon, icon: Building2, count: 'waitingCommon' },
  { label: '세대별 통계', href: paths.adminStats, icon: ChartColumn, isSuperOnly: true },
  { label: '세대 하자', href: paths.adminDefects, icon: ClipboardList, isSuperOnly: true },
  { label: '리포트', href: paths.adminReports, icon: FileText, isSuperOnly: true },
] as const
const settings = [
  { label: '동·호수', href: paths.adminUnits, icon: Warehouse },
  { label: '도면', href: paths.adminFloorplans, icon: Map, isSuperOnly: true },
  { label: '변경 기록', href: paths.adminLogs, icon: History, isSuperOnly: true },
] as const

export function AdminLayout() {
  const { pathname } = useLocation()
  const { signOut } = useAuth()
  const act = useAction()
  const isSuper = useCanOpen('superAdmin')
  const canSee = (item: object) => isSuper || !('isSuperOnly' in item)
  // 화면을 옮기거나 안쪽 화면이 처리를 마치고 부를 때 대기 건수를 다시 센다.
  const { data, reload } = useQuery(`nav-${pathname}`, (api) => api.adminSummary())
  const isSelected = (href: string) => (href === paths.admin ? pathname === href : pathname.startsWith(href))

  return (
    <AppShell
      contentPadding={6}
      sideNav={
        <SideNav
          header={
            <SideNavHeading
              icon={<img src={symbol} alt="" width={28} height={28} />}
              heading="하자 관리"
              subheading={isSuper ? '최고 관리자' : '관리자'}
              headingHref={paths.admin}
            />
          }
          footer={
            <SideNavSection title="계정" isHeaderHidden>
              <Button variant="permission" label="입주민 화면 보기" href={paths.home} />
              <SideNavItem label="로그아웃" onClick={() => act(signOut)} />
            </SideNavSection>
          }
        >
          <SideNavSection title="처리" isHeaderHidden>
            {items.filter(canSee).map((item) => {
              const count = 'count' in item ? data?.[item.count] : 0
              return (
                <SideNavItem
                  key={item.href}
                  label={item.label}
                  icon={item.icon}
                  href={item.href}
                  isSelected={isSelected(item.href)}
                  endContent={count ? <Badge variant="error" label={count} /> : undefined}
                />
              )
            })}
          </SideNavSection>
          <SideNavSection title={isSuper ? '설정과 기록' : '설정'}>
            {settings.filter(canSee).map((item) => (
              <SideNavItem key={item.href} label={item.label} icon={item.icon} href={item.href} isSelected={isSelected(item.href)} />
            ))}
          </SideNavSection>
        </SideNav>
      }
    >
      <Outlet context={reload} />
    </AppShell>
  )
}
