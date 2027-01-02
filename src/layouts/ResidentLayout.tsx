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
import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import logo from '../assets/luciant.svg'
import { paths } from '../app/paths'
import { useCanOpen } from '../auth/useCanOpen'
import { InstallPopup } from '../install/InstallPopup'
import { DirectionGate } from './DirectionGate'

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
  const canOpenAdmin = useCanOpen('admin')
  const isNarrow = useMediaQuery(canOpenAdmin ? '(max-width: 900px)' : '(max-width: 768px)')
  const bottomNavRef = useRef<HTMLDivElement>(null)
  const isSelected = (href: string) => (href === paths.home ? pathname === href : pathname.startsWith(href))
  const usesSurfaceCanvas = pathname === paths.home || pathname === paths.defects || pathname === paths.floorplan || pathname === paths.contacts || pathname === paths.moveInGuide

  // 하단 고정 메뉴가 키보드 초점을 가리지 않도록 AppShell의 실제 스크롤 영역([role="main"])에 실측 높이를 반영한다.
  // 하단 메뉴 자체가 env(safe-area-inset-bottom)를 포함하므로 main의 하단 안전 영역 여백은 중복 적용하지 않는다.
  useEffect(() => {
    const nav = bottomNavRef.current
    const main = nav?.closest<HTMLElement>('[role="main"]')
    if (!isNarrow || !nav || !main) return

    const sync = () => {
      const height = Math.ceil(nav.getBoundingClientRect().height)
      if (height <= 0) return
      main.style.scrollPaddingBlockEnd = `${height + 16}px`
      main.style.paddingBlockEnd = '0px'
      main.style.setProperty('--photo-bar-bottom', `${height + 16}px`)
    }
    sync()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    observer?.observe(nav)
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', sync)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
      main.style.removeProperty('scroll-padding-block-end')
      main.style.removeProperty('padding-block-end')
      main.style.removeProperty('--photo-bar-bottom')
    }
  }, [isNarrow])

  return (
    <AppShell
      mobileNav={false}
      topNav={
        <TopNav
          label="입주민 메뉴"
          heading={<TopNavHeading logo={<img src={logo} alt="" width={80} />} heading="하자 관리" headingHref={paths.home} />}
          startContent={
            !isNarrow &&
            items.map((item) => <TopNavItem key={item.href} label={item.label} href={item.href} isSelected={isSelected(item.href)} />)
          }
          endContent={
            <HStack gap={2} vAlign="center" hAlign="end" wrap="nowrap" paddingInlineEnd={1}>
              {canOpenAdmin && <Button variant="permission" label="관리자 화면 보기" size="sm" href={paths.admin} style={{ flexShrink: 0 }} />}
              <Link href={paths.me} className="standalone-link" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                내 정보
              </Link>
            </HStack>
          }
        />
      }
    >
      <VStack className="resident-canvas" minHeight="100%" style={{ background: usesSurfaceCanvas ? 'var(--color-background-body)' : undefined }}>
        <StackItem size="fill" className="resident-content">
          <VStack
            paddingBlock={isNarrow ? 4 : 6}
            style={{
              paddingInlineStart: `max(${isNarrow ? 'var(--spacing-4)' : 'var(--spacing-6)'}, env(safe-area-inset-left, 0px))`,
              paddingInlineEnd: `max(${isNarrow ? 'var(--spacing-4)' : 'var(--spacing-6)'}, env(safe-area-inset-right, 0px))`,
            }}
          >
            <DirectionGate>
              <Outlet />
              {/* 등록이나 도면 작업을 가리지 않게 홈에서만 띄운다. */}
              {pathname === paths.home && <InstallPopup />}
            </DirectionGate>
          </VStack>
        </StackItem>
        {isNarrow && (
          <Grid
            ref={bottomNavRef}
            columns={5}
            role="navigation"
            aria-label="아래쪽 메뉴"
            style={{
              position: 'sticky',
              bottom: 0,
              zIndex: 10,
              background: 'var(--color-background-surface)',
              borderBlockStart: '1px solid var(--color-border)',
              paddingBlockEnd: 'env(safe-area-inset-bottom, 0px)',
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
                <VStack hAlign="center" gap={1} paddingBlock={2}>
                  <Icon icon={item.icon} color="inherit" />
                  <Text type="supporting" color="inherit">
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
