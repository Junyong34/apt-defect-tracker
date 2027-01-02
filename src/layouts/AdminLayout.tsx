import { AppShell } from '@astryxdesign/core/AppShell'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Icon } from '@astryxdesign/core/Icon'
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { VStack } from '@astryxdesign/core/Stack'
import { ArrowLeftRight, Building2, ChartColumn, ClipboardList, FileText, History, House, LogOut, Map, Phone, UsersRound, Warehouse } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'
import { useAuth, useQuery } from '../api/context'
import symbol from '../assets/symbol.svg'
import { paths } from '../app/paths'
import { useCanOpen } from '../auth/useCanOpen'
import { useAction } from '../components/useAction'

const home = [{ label: '관리자 홈', href: paths.admin, icon: House }] as const
const approvals = [
  { label: '회원', href: paths.adminMembers, icon: UsersRound, count: 'waitingMembers' },
  { label: '공용부 하자', href: paths.adminCommon, icon: Building2, count: 'waitingCommon' },
] as const
const defects = [
  { label: '세대별 통계', href: paths.adminStats, icon: ChartColumn, isSuperOnly: true },
  { label: '세대 하자', href: paths.adminDefects, icon: ClipboardList, isSuperOnly: true },
  { label: '리포트', href: paths.adminReports, icon: FileText, isSuperOnly: true },
] as const
const settings = [
  { label: '동·호수', href: paths.adminUnits, icon: Warehouse },
  { label: '연락처', href: paths.adminContacts, icon: Phone },
  { label: '도면', href: paths.adminFloorplans, icon: Map, isSuperOnly: true },
  { label: '변경 기록', href: paths.adminLogs, icon: History, isSuperOnly: true },
] as const

export function AdminLayout() {
  const { pathname } = useLocation()
  const { signOut } = useAuth()
  const act = useAction()
  const isSuper = useCanOpen('superAdmin')
  const isNarrow = useMediaQuery('(max-width: 768px)')
  const canSee = (item: object) => isSuper || !('isSuperOnly' in item)
  // 화면을 옮기거나 안쪽 화면이 처리를 마치고 부를 때 대기 건수를 다시 센다.
  const { data, reload } = useQuery(`nav-${pathname}`, (api) => api.adminSummary())
  const sections = [
    { title: '홈', items: home },
    { title: '승인과 처리', items: approvals },
    { title: '하자 현황', items: defects },
    { title: isSuper ? '설정과 기록' : '설정', items: settings },
  ]
  const isSelected = (href: string) => (href === paths.admin ? pathname === href : pathname.startsWith(href))

  return (
    <AppShell
      variant="section"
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
              <VStack gap={3} paddingBlockStart={2}>
                <Button variant="permission" label="입주민 화면 보기" icon={<Icon icon={ArrowLeftRight} size="sm" />} width="100%" href={paths.home} />
                <Divider />
                <SideNavItem label="로그아웃" icon={LogOut} onClick={() => act(signOut)} />
              </VStack>
            </SideNavSection>
          }
        >
          {sections.map(({ title, items }) => {
            const shown = items.filter(canSee)
            if (shown.length === 0) return null
            return (
              <SideNavSection key={title} title={title} isHeaderHidden={title === '홈'}>
                {shown.map((item) => {
                  const count = 'count' in item && data ? data[item.count] : undefined
                  return (
                    <SideNavItem
                      key={item.href}
                      label={item.label}
                      aria-label={count !== undefined ? `${item.label}, 승인 대기 ${count}건` : undefined}
                      icon={item.icon}
                      href={item.href}
                      isSelected={isSelected(item.href)}
                      endContent={count !== undefined ? <Badge variant={count > 0 ? 'warning' : 'neutral'} label={count} /> : undefined}
                    />
                  )
                })}
              </SideNavSection>
            )
          })}
        </SideNav>
      }
    >
      <VStack className="admin-canvas" minHeight="100%" padding={isNarrow ? 4 : 6} hAlign="center">
        {/* 화면마다 왼쪽 선이 달라지지 않도록 폭은 여기서만 정한다. */}
        <VStack width="100%" maxWidth={1280}>
          <Outlet context={reload} />
        </VStack>
      </VStack>
    </AppShell>
  )
}
