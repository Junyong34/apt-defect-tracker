import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

/** 화면에 다른 코드가 끼어들어도 실행되거나 로그인 토큰을 밖으로 보내지 못하게, 우리 사이트와 우리 Supabase만 허락한다. */
const contentSecurityPolicy = (supabaseUrl = '') =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "manifest-src 'self'",
    `connect-src 'self' ${supabaseUrl && new URL(supabaseUrl).origin}`.trim(),
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')

export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    // 개발 서버는 끼워 넣는 코드로 새로고침하고, 초안은 다른 사이트 안에서 열리므로 뺀다.
    command === 'build' && mode !== 'demo' && {
      name: 'content-security-policy',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL) },
          injectTo: 'head-prepend' as const,
        },
      ],
    },
  ],
  // 사진은 `npm run dev:api`가 받는다.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
}))
