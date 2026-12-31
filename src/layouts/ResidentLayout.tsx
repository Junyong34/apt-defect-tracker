import { AppShell } from '@astryxdesign/core/AppShell'
import { Button } from '@astryxdesign/core/Button'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav'
import { Building2, ClipboardList, FileText, House, Map } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'
import { paths } from '../app/paths'
import { resolveAccess } from '../auth/access'
import { useSession } from '../auth/SessionContext'

const items = [
  { label: '홈', href: paths.home, icon: House },
  { label: '우리 집', href: paths.defects, icon: ClipboardList },
  { label: '도면', href: paths.floorplan, icon: Map },
  { label: '공용부', href: paths.common, icon: Building2 },
  { label: '리포트', href: paths.report, icon: FileText },
]

/** 휴대폰에서는 메뉴를 엄지가 닿는 아래쪽에 둔다. 데스크탑에서는 위쪽 메뉴를 쓴다. */
export function ResidentLayout() {
  const { pathname } = useLocation()
  const session = useSession()
  const isNarrow = useMediaQuery('(max-width: 768px)')
  const canOpenAdmin = resolveAccess(session, 'admin').kind === 'allow'
  const isSelected = (href: string) => (href === paths.home ? pathname === href : pathname.startsWith(href))

  return (
    <AppShell
      mobileNav={false}
      topNav={
        <TopNav
          label="입주민 메뉴"
          heading={<TopNavHeading heading="하자 관리" headingHref={paths.home} />}
          startContent={
            !isNarrow &&
            items.map((item) => <TopNavItem key={item.href} label={item.label} href={item.href} isSelected={isSelected(item.href)} />)
          }
          endContent={
            <HStack gap={4} vAlign="center" paddingInlineEnd={2}>
              {canOpenAdmin && <Button variant="permission" label="관리자 화면" size="sm" href={paths.admin} />}
              <Link href={paths.me}>내 정보</Link>
            </HStack>
          }
        />
      }
    >
      <VStack minHeight="100%">
        <StackItem size="fill">
          <VStack paddingInline={isNarrow ? 4 : 6} paddingBlock={isNarrow ? 4 : 6}>
            <Outlet />
          </VStack>
        </StackItem>
        {isNarrow && (
          <Grid
            columns={5}
            role="navigation"
            aria-label="아래쪽 메뉴"
            style={{
              position: 'sticky',
              bottom: 0,
              zIndex: 1,
              background: 'var(--color-background-surface)',
              borderBlockStart: '1px solid var(--color-border-emphasized)',
              paddingBlockEnd: 'env(safe-area-inset-bottom)',
            }}
          >
            {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  color={isSelected(item.href) ? 'accent' : 'secondary'}
                  aria-current={isSelected(item.href) ? 'page' : undefined}
                  display="block"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <VStack hAlign="center" gap={0.5} paddingBlock={2}>
                    <Icon icon={item.icon} color="inherit" />
                    <Text type="supporting" color="inherit" weight={isSelected(item.href) ? 'bold' : 'normal'}>
                      {item.label}
                    </Text>
                  </VStack>
                </Link>
            ))}
          </Grid>
        )}
      </VStack>
    </AppShell>
  )
}
