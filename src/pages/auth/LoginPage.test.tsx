import { LinkProvider } from '@astryxdesign/core/Link'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Link } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/ApiError'
import { AuthContext } from '../../api/context'
import type { AuthActions } from '../../api/types'
import { paths } from '../../app/paths'
import { LoginPage } from './LoginPage'

afterEach(cleanup)

function renderLogin(overrides: Partial<AuthActions> = {}) {
  const auth: AuthActions = {
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => {}),
    quickSignUp: vi.fn(async () => {}),
    quickSignIn: vi.fn(async () => {}),
    resetPassword: vi.fn(async () => {}),
    resendEmail: vi.fn(async () => {}),
    setPassword: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...overrides,
  }
  const router = createMemoryRouter(
    [
      { path: paths.login, Component: LoginPage },
      { path: '*', element: null },
    ],
    { initialEntries: [paths.login] },
  )
  render(
    <LinkProvider component={Link}>
      <AuthContext value={auth}>
        <RouterProvider router={router} />
      </AuthContext>
    </LinkProvider>,
  )
  return { auth }
}

const switchToEmail = () => {
  fireEvent.click(screen.getByRole('button', { name: '이메일' }))
}

describe('LoginPage 입력 검증과 인증 오류', () => {
  it('이메일 없이 비밀번호만 입력하면 이메일만 오류이고 초점이 이메일로 이동한다', () => {
    const { auth } = renderLogin()
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')

    fireEvent.change(password, { target: { value: 'secret-pass' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))

    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(password.getAttribute('aria-invalid')).toBeNull()
    expect(screen.getByText('이메일을 입력해 주세요.')).toBeTruthy()
    expect(document.activeElement).toBe(email)
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('올바른 이메일만 입력하면 비밀번호만 오류이고 초점이 비밀번호로 이동한다', () => {
    const { auth } = renderLogin()
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')

    fireEvent.change(email, { target: { value: 'user@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))

    expect(email.getAttribute('aria-invalid')).toBeNull()
    expect(password.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeTruthy()
    expect(document.activeElement).toBe(password)
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('잘못된 이메일 형식과 빈 비밀번호는 각각 연결되고 수정한 필드만 오류가 해제된다', () => {
    const { auth } = renderLogin()
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')

    fireEvent.change(email, { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))

    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(password.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('name@example.com처럼 이메일 주소를 입력해 주세요.')).toBeTruthy()
    expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeTruthy()
    expect(document.activeElement).toBe(email)
    expect(auth.signIn).not.toHaveBeenCalled()

    // 이메일만 고치면 이메일 오류만 사라지고 비밀번호 오류는 유지된다.
    fireEvent.change(email, { target: { value: 'user@example.com' } })
    expect(email.getAttribute('aria-invalid')).toBeNull()
    expect(password.getAttribute('aria-invalid')).toBe('true')
  })

  it('비밀번호 앞뒤 공백을 제거하지 않고 전달하며 인증 실패 시 폼 공통 안내를 한 번만 표시한다', async () => {
    const signIn = vi
      .fn<AuthActions['signIn']>()
      .mockRejectedValueOnce(new ApiError('invalid', 'raw invalid'))
      .mockResolvedValueOnce(undefined)
    renderLogin({ signIn })
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')

    fireEvent.change(email, { target: { value: '  user@example.com  ' } })
    fireEvent.change(password, { target: { value: '  pass word  ' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))

    const message = await screen.findByText('이메일과 비밀번호를 확인해 주세요. 비밀번호가 기억나지 않으면 재설정해 주세요.')
    expect(message.closest('[role="alert"]')).toBeTruthy()
    expect(screen.getAllByText('이메일과 비밀번호를 확인해 주세요. 비밀번호가 기억나지 않으면 재설정해 주세요.')).toHaveLength(1)
    expect(signIn).toHaveBeenCalledWith('user@example.com', '  pass word  ')
    expect(email.getAttribute('aria-invalid')).toBeNull()
    expect(password.getAttribute('aria-invalid')).toBeNull()
    expect(screen.getByRole('link', { name: '비밀번호를 잊었어요' }).getAttribute('href')).toBe(paths.resetPassword)

    // 실패 뒤 재시도 가능
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(2))
  })

  it('잠금·통신 오류 메시지는 일반 인증 실패로 덮지 않고, 진행 중 중복 제출을 막는다', async () => {
    let rejectFirst!: (reason?: unknown) => void
    const signIn = vi.fn<AuthActions['signIn']>(
      () =>
        new Promise((_, reject) => {
          rejectFirst = reject
        }),
    )
    renderLogin({ signIn })
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')

    fireEvent.change(email, { target: { value: 'user@example.com' } })
    fireEvent.change(password, { target: { value: 'password1234' } })
    fireEvent.keyDown(password, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    fireEvent.keyDown(email, { key: 'Enter' })

    expect(signIn).toHaveBeenCalledTimes(1)

    rejectFirst(new ApiError('unavailable', '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'))
    const message = await screen.findByText('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
    expect(message.closest('[role="alert"]')).toBeTruthy()
  })

  it('빠른 로그인 빈칸 제출 시 모든 필드 오류를 표시하고 첫 오류 칸인 동으로 초점을 옮긴다', () => {
    const { auth } = renderLogin()
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))

    const dong = screen.getByLabelText('동')
    expect(dong.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('호').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('카페 닉네임').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('간편번호 6자리').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(dong)
    expect(auth.quickSignIn).not.toHaveBeenCalled()
  })

  it('빠른 로그인 인증 실패·잠금 안내, 중복 제출 방지, 간편번호 복구 안내가 동작한다', async () => {
    let rejectFirst!: (reason?: unknown) => void
    const quickSignIn = vi
      .fn<AuthActions['quickSignIn']>()
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirst = reject
          }),
      )
      .mockRejectedValueOnce(new ApiError('unavailable', '여러 번 틀려 잠시 막혔습니다. 15분 뒤에 다시 해 주세요.'))
    renderLogin({ quickSignIn })

    fireEvent.change(screen.getByLabelText('동'), { target: { value: '101' } })
    fireEvent.change(screen.getByLabelText('호'), { target: { value: '1203' } })
    fireEvent.change(screen.getByLabelText('카페 닉네임'), { target: { value: '별빛맘' } })
    const pin = screen.getByLabelText('간편번호 6자리')
    expect(pin.getAttribute('autocomplete')).toBe('off')
    fireEvent.change(pin, { target: { value: '730518' } })

    fireEvent.keyDown(pin, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    expect(quickSignIn).toHaveBeenCalledTimes(1)

    rejectFirst(new ApiError('invalid', 'wrong'))
    const authMsg = await screen.findByText('동·호수, 카페 닉네임과 간편번호를 확인해 주세요. 가입 신청 중이라면 승인 후 다시 시도해 주세요.')
    expect(authMsg.closest('[role="alert"]')).toBeTruthy()

    // 잠금 오류는 원문 유지
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    const lockMsg = await screen.findByText('여러 번 틀려 잠시 막혔습니다. 15분 뒤에 다시 해 주세요.')
    expect(lockMsg.closest('[role="alert"]')).toBeTruthy()

    // 간편번호 복구 안내를 펼쳐야 재신청 링크와 결과가 함께 보인다.
    const toggle = screen.getByRole('button', { name: '간편번호를 잊었어요' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const link = screen.getByRole('link', { name: '빠른 가입을 다시 신청' })
    expect(link.getAttribute('href')).toBe(paths.signupQuick)
    expect(document.body.textContent).toContain('승인되면 간편번호가 바뀌고 기존 기기에서는 로그아웃됩니다. 하자 글은 그대로 유지됩니다.')
  })

  it('이메일과 비밀번호에 htmlName과 자동완성 속성이 지정된다', () => {
    renderLogin()
    switchToEmail()
    const email = screen.getByLabelText('이메일')
    const password = screen.getByLabelText('비밀번호')
    expect(email.getAttribute('name')).toBe('email')
    expect(email.getAttribute('autocomplete')).toBe('email')
    expect(password.getAttribute('name')).toBe('password')
    expect(password.getAttribute('autocomplete')).toBe('current-password')
  })
})
