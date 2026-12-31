import { LinkProvider } from '@astryxdesign/core/Link'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Link } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/ApiError'
import { ApiContext, AuthContext } from '../../api/context'
import type { Api, AuthActions, Me } from '../../api/types'
import { paths } from '../../app/paths'
import { MePage } from './MePage'

afterEach(cleanup)

const baseMe: Me = {
  uid: 'u-1',
  name: '김하늘',
  email: 'a@example.com',
  quickCode: null,
  relation: '소유자',
  role: 'resident',
  approval: 'approved',
  emailVerified: true,
  requestedOn: '2026-12-03',
  unit: { id: 'unit-1', dong: 101, ho: 1203, planType: '74A', mirrored: false, isOrientationChecked: true },
  unitRequest: null,
  reason: '',
}

function renderMe(apiOverrides: Partial<Api>, authOverrides: Partial<AuthActions> = {}) {
  const api = {
    me: vi.fn(async () => baseMe),
    household: vi.fn(async () => ['김하늘', '이바다']),
    ...apiOverrides,
  } as unknown as Api
  const auth: AuthActions = {
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => {}),
    quickSignUp: vi.fn(async () => {}),
    quickSignIn: vi.fn(async () => {}),
    resetPassword: vi.fn(async () => {}),
    resendEmail: vi.fn(async () => {}),
    setPassword: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...authOverrides,
  }
  const router = createMemoryRouter(
    [
      { path: paths.me, Component: MePage },
      { path: '*', element: null },
    ],
    { initialEntries: [paths.me] },
  )
  render(
    <LinkProvider component={Link}>
      <ToastViewport>
        <AuthContext value={auth}>
          <ApiContext value={api}>
            <RouterProvider router={router} />
          </ApiContext>
        </AuthContext>
      </ToastViewport>
    </LinkProvider>,
  )
  return { api, auth }
}

describe('MePage 로그아웃과 호수 신청 상태', () => {
  it('조회 로딩 중에도 로그아웃 버튼이 정확히 한 개 보이고 동작한다', async () => {
    const { auth } = renderMe({ me: () => new Promise(() => {}), household: () => new Promise(() => {}) })
    const buttons = screen.getAllByRole('button', { name: '로그아웃' })
    expect(buttons).toHaveLength(1)
    fireEvent.click(buttons[0])
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1))
  })

  it('조회 실패 시에도 로그아웃 버튼이 정확히 한 개 보이고, 로그아웃 실패 후 재시도할 수 있다', async () => {
    const signOut = vi
      .fn<AuthActions['signOut']>()
      .mockRejectedValueOnce(new ApiError('unavailable', '연결이 끊겼습니다.'))
      .mockResolvedValueOnce(undefined)
    renderMe({ me: vi.fn(async () => { throw new ApiError('unavailable', '불러오지 못했습니다.') }) }, { signOut })

    expect(await screen.findByRole('heading', { name: '불러오지 못했습니다' })).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: '로그아웃' })
    expect(buttons).toHaveLength(1)

    fireEvent.click(buttons[0])
    expect(await screen.findByText('연결이 끊겼습니다.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(2))
  })

  it('호수 변경 폼을 열었을 때와 변경 대기 상태에서도 로그아웃 버튼이 정확히 한 개다', async () => {
    renderMe({})
    await screen.findByText('101동 1203호')
    expect(screen.getAllByRole('button', { name: '로그아웃' })).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: '호수 변경 신청' }))
    expect(await screen.findByRole('heading', { level: 2, name: '호수 변경 신청' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: '로그아웃' })).toHaveLength(1)
    cleanup()

    renderMe({
      me: vi.fn(async (): Promise<Me> => ({ ...baseMe, unitRequest: { dong: 102, ho: 705, planType: '74A', mirrored: null } })),
    })
    expect(await screen.findByText('102동 705호로 변경 신청 중')).toBeTruthy()
    expect(screen.getByText('승인될 때까지 지금 호수를 그대로 이용합니다.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: '로그아웃' })).toHaveLength(1)
  })

  it('호수 미연결 상태에서는 호수 신청을 안내하고, 연결 전 신청 대기 시 기존 호수 이용 문구를 표시하지 않는다', async () => {
    renderMe({ me: vi.fn(async () => ({ ...baseMe, unit: null, unitRequest: null })), household: vi.fn(async () => []) })
    expect(await screen.findByRole('button', { name: '호수 신청' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '호수 변경 신청' })).toBeNull()
    expect(screen.getAllByRole('button', { name: '로그아웃' })).toHaveLength(1)
    cleanup()

    renderMe({
      me: vi.fn(async (): Promise<Me> => ({
        ...baseMe,
        unit: null,
        unitRequest: { dong: 102, ho: 705, planType: '74A', mirrored: null },
      })),
      household: vi.fn(async () => []),
    })
    expect(await screen.findByText('102동 705호 신청 중')).toBeTruthy()
    expect(screen.queryByText(/지금 호수를 그대로/)).toBeNull()
    expect(screen.getAllByRole('button', { name: '로그아웃' })).toHaveLength(1)
  })
})
