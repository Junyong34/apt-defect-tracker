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
      element.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (prevPathnameRef.current === pathname) return
    prevPathnameRef.current = pathname
    const target = headingRef.current ?? document.querySelector<HTMLElement>('h1[tabindex="-1"], [role="main"]')
    if (target) {
      pendingFocusRef.current = false
      target.focus({ preventScroll: true })
    } else {
      pendingFocusRef.current = true
    }
  }, [pathname])

  const controller = useMemo(() => ({ hasShell: true, registerHeading }), [registerHeading])

  return (
    <RouteFocusContext value={controller}>
      <Outlet />
    </RouteFocusContext>
  )
}
