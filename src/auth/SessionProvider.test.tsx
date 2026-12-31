import type { AuthChangeEvent, Session as AuthSession } from '@supabase/supabase-js'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Account } from './access'
import { loadAccount } from './account'
import { useSession } from './SessionContext'
import { SessionProvider } from './SessionProvider'

const listeners = vi.hoisted(() => new Set<(event: AuthChangeEvent, session: AuthSession | null) => void>())
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (listener: (event: AuthChangeEvent, session: AuthSession | null) => void) => {
        listeners.add(listener)
        return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
      },
    },
  },
}))
vi.mock('./account', () => ({ loadAccount: vi.fn() }))

const approved: Account = { approval: 'approved', role: 'resident' }
const seen: string[] = []

function Probe() {
  const session = useSession()
  const text = session.status === 'signedIn' ? `${session.email} ${session.account.approval} ${session.emailVerified}` : session.status
  seen.push(text)
  return <p>{text}</p>
}

const emit = (event: AuthChangeEvent, id?: string, confirmed = true) =>
  act(async () => {
    const user = id && { id, email: `${id}@example.com`, email_confirmed_at: confirmed ? '2026-01-01' : undefined }
    for (const listener of listeners) listener(event, user ? ({ user } as AuthSession) : null)
  })

beforeEach(() => {
  seen.length = 0
  vi.mocked(loadAccount).mockReset().mockResolvedValue(approved)
  render(<SessionProvider><Probe /></SessionProvider>)
})
afterEach(cleanup)

it('로그인 정보가 없으면 로그아웃 상태가 된다', async () => {
  expect(screen.getByText('loading')).toBeTruthy()
  await emit('INITIAL_SESSION')
  expect(screen.getByText('signedOut')).toBeTruthy()
})

it('같은 사람의 토큰이 갱신돼도 화면을 비우지 않는다', async () => {
  await emit('INITIAL_SESSION', 'a')
  seen.length = 0
  await emit('TOKEN_REFRESHED', 'a')
  await emit('SIGNED_IN', 'a')
  expect(seen).not.toContain('loading')
  expect(loadAccount).toHaveBeenCalledTimes(1)
})

it('이메일 인증 전이면 인증되지 않은 것으로 본다', async () => {
  await emit('SIGNED_IN', 'a', false)
  expect(screen.getByText('a@example.com approved false')).toBeTruthy()
})

it('계정 정보를 읽지 못하면 승인 대기로 본다', async () => {
  vi.mocked(loadAccount).mockRejectedValue(new Error('offline'))
  await emit('SIGNED_IN', 'a')
  expect(screen.getByText('a@example.com pending true')).toBeTruthy()
})

it('읽는 사이에 로그아웃하면 이전 결과를 버린다', async () => {
  let finish = (_account: Account) => {}
  vi.mocked(loadAccount).mockReturnValue(new Promise((resolve) => (finish = resolve)))
  await emit('SIGNED_IN', 'a')
  await emit('SIGNED_OUT')
  await act(async () => finish(approved))
  expect(screen.getByText('signedOut')).toBeTruthy()
})
