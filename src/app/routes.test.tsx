import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import { parseDevSession } from '../auth/devSession'
import { SessionContext } from '../auth/SessionContext'
import { routes } from './routes'

afterEach(cleanup)

function open(path: string, as?: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <SessionContext value={parseDevSession(as) ?? { status: 'signedOut' }}>
      <RouterProvider router={router} />
    </SessionContext>,
  )
}

it.each([
  ['/', undefined, '로그인'],
  ['/admin', undefined, '로그인'],
  ['/admin', 'pending', '관리자 승인을 기다리는 중입니다'],
  ['/admin', 'resident', '입주민 화면'],
  ['/admin/users', 'resident', '입주민 화면'],
  ['/admin', 'admin', '관리자 화면'],
  ['/admin/unknown', 'admin', '페이지를 찾을 수 없습니다'],
  ['/', 'admin', '입주민 화면'],
  ['/unknown', undefined, '페이지를 찾을 수 없습니다'],
])('%s 주소를 %s 권한으로 열면 "%s" 화면이 나온다', async (path, as, title) => {
  open(path, as)
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy()
})
