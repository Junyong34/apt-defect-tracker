import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Providers } from './app/Providers'
import { routes } from './app/routes'
import './index.css'

const appRoutes = [{ Component: Providers, children: routes }]

/** 초안 미리보기 페이지는 주소를 바꿀 수 없어 #defects--new 꼴로 화면을 기억한다. */
function createPreviewRouter() {
  const fromHash = () => {
    const name = location.hash.slice(1)
    return name === '' || name === 'home' ? '/' : `/${name.replaceAll('--', '/')}`
  }
  const router = createMemoryRouter(appRoutes, { initialEntries: [fromHash()] })
  router.subscribe(({ location: { pathname } }) => {
    const hash = `#${pathname.slice(1).replaceAll('/', '--') || 'home'}`
    if (hash !== location.hash) history.replaceState(null, '', hash)
  })
  addEventListener('hashchange', () => {
    if (fromHash() !== router.state.location.pathname) void router.navigate(fromHash())
  })
  return router
}

const router = import.meta.env.MODE === 'demo' ? createPreviewRouter() : createBrowserRouter(appRoutes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
