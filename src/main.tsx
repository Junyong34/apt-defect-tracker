import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Providers } from './app/Providers'
import { routes } from './app/routes'
import { ErrorPage } from './pages/ErrorPage'
import './index.css'

const appRoutes = [{ Component: Providers, ErrorBoundary: ErrorPage, children: routes }]

/**
 * 초안 미리보기 페이지는 주소를 바꿀 수 없어 #defects--new 꼴로 화면을 기억한다.
 * 휴대폰 뒤로 가기를 눌러 볼 수 있도록 방문 순서를 브라우저 기록에도 남긴다.
 */
function createPreviewRouter() {
  const fromHash = () => {
    const name = location.hash.slice(1)
    return name === '' || name === 'home' ? '/' : `/${name.replaceAll('--', '/')}`
  }
  const router = createMemoryRouter(appRoutes, { initialEntries: [fromHash()] })
  let index = 0
  const keys = [router.state.location.key]
  history.replaceState({ index }, '')
  router.subscribe(({ location: { pathname, key }, historyAction }) => {
    if (key === keys[index]) return
    if (historyAction === 'POP') {
      // 앱이 스스로 되감은 경우 브라우저 기록도 같은 자리로 옮긴다.
      const delta = keys.indexOf(key) - index
      index += delta
      history.go(delta)
      return
    }
    const hash = `#${pathname.slice(1).replaceAll('/', '--') || 'home'}`
    if (historyAction === 'PUSH') {
      keys.splice(++index, Infinity, key)
      history.pushState({ index }, '', hash)
    } else {
      keys[index] = key
      history.replaceState({ index }, '', hash)
    }
  })
  addEventListener('popstate', ({ state }: PopStateEvent) => {
    if (typeof state?.index !== 'number') return
    const delta = state.index - index
    index = state.index
    if (delta !== 0) void router.navigate(delta)
  })
  addEventListener('hashchange', () => {
    // 주소창에서 직접 바꾼 경우다. 앞뒤로 간 경우는 위에서 처리했다.
    if (typeof history.state?.index === 'number') return
    // 새로 생긴 기록을 되돌린 뒤 라우터가 같은 주소를 다시 쌓게 한다.
    const path = fromHash()
    addEventListener('popstate', () => void router.navigate(path), { once: true })
    history.back()
  })
  return router
}

const router = import.meta.env.MODE === 'demo' ? createPreviewRouter() : createBrowserRouter(appRoutes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
