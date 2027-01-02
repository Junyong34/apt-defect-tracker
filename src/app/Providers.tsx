import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { LinkProvider } from '@astryxdesign/core/Link'
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js'
import { Theme } from '@astryxdesign/core/theme'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { lazy, Suspense, type ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { SessionProvider } from '../auth/SessionProvider'
import { PageLoading } from '../pages/PageLoading'
import { aptTheme } from '../theme/apt'

// 가짜 데이터로 도는 초안은 `npm run build:demo`와, Supabase 설정이 없는 개발 서버에서만 쓴다.
// 조건을 다른 파일로 빼면 운영 빌드에 가짜 데이터와 도면이 남는다(scripts/check-dist.mjs가 확인).
const DemoRoot =
  import.meta.env.MODE === 'demo' || (import.meta.env.DEV && !(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY))
    ? lazy(() => import('../demo/DemoRoot'))
    : null

/** 화면 모양에 필요한 것만 감싼다. 오류 화면도 같이 쓰므로 로그인이나 데이터에 기대지 않는다. */
export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale="ko-KR" messages={{ 'ko-KR': koKR }}>
      {/* 도면과 사진이 흰 바탕이라 초안은 밝은 화면만 다룬다. */}
      <Theme theme={aptTheme} mode="light">
        <LinkProvider component={Link}>{children}</LinkProvider>
      </Theme>
    </InternationalizationProvider>
  )
}

export function Providers() {
  return (
    <AppFrame>
      <ToastViewport>
        {DemoRoot ? (
          <Suspense fallback={<PageLoading />}>
            <DemoRoot />
          </Suspense>
        ) : (
          <SessionProvider>
            <Outlet />
          </SessionProvider>
        )}
      </ToastViewport>
    </AppFrame>
  )
}
