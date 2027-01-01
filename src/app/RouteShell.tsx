import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import { pageTitleForPath, RouteFocusContext, usePageTitle } from '../components/usePageTitle'

/** 경로별 정적 탭 제목을 갱신하고, 실제 경로가 바뀔 때만 새 화면 제목으로 초점을 옮긴다. */
export function RouteShell() {
  const { pathname } = useLocation()
  usePageTitle(pageTitleForPath(pathname))

  const prevPathnameRef = useRef(pathname)
  const headingRef = useRef<HTMLElement | null>(null)
  const pendingFocusRef = useRef(false)

  const registerHeading = useCallback((element: HTMLElement | null) => {
    headingRef.current = element
    if (element && pendingFocusRef.current) {
      pendingFocusRef.current = false
      // 기다리는 동안 사용자가 다른 곳으로 옮긴 초점은 빼앗지 않는다.
      const active = document.activeElement
      if (!active || active === document.body || active.getAttribute('role') === 'main') element.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (prevPathnameRef.current === pathname) return
    prevPathnameRef.current = pathname
    const heading = headingRef.current ?? document.querySelector<HTMLElement>('h1[tabindex="-1"]')
    // 글을 불러온 뒤에야 제목이 나오는 화면은 본문에 먼저 두었다가 제목이 나오면 옮긴다.
    pendingFocusRef.current = !heading
    const target = heading ?? document.querySelector<HTMLElement>('[role="main"]')
    target?.focus({ preventScroll: true })
  }, [pathname])

  const controller = useMemo(() => ({ hasShell: true, registerHeading }), [registerHeading])

  return (
    <RouteFocusContext value={controller}>
      <Outlet />
    </RouteFocusContext>
  )
}
