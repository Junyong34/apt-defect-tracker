import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { LinkProvider } from '@astryxdesign/core/Link'
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { SessionProvider } from '../auth/SessionProvider'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale="ko-KR" messages={{ 'ko-KR': koKR }}>
      <Theme theme={neutralTheme}>
        <LinkProvider component={Link}>
          <SessionProvider>{children}</SessionProvider>
        </LinkProvider>
      </Theme>
    </InternationalizationProvider>
  )
}
