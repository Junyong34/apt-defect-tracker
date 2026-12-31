import type { AuthChangeEvent, Session as AuthSession } from '@supabase/supabase-js'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../api/ApiError'
import type { Me } from '../api/types'
import { useApi } from '../api/context'
import { useSession } from './SessionContext'
import { SessionProvider } from './SessionProvider'

const listeners = vi.hoisted(() => new Set<(event: AuthChangeEvent, session: AuthSession | null) => void>())
const rpc = vi.hoisted(() => vi.fn())
const signOut = vi.hoisted(() => vi.fn(async () => ({ error: null })))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc,
    auth: {
      signOut,
      onAuthStateChange: (listener: (event: AuthChangeEvent, session: AuthSession | null) => void) => {
        listeners.add(listener)
        return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
      },
    },
  },
}))

type Answer = { data: Partial<Me>; error: null } | { data: null; error: { code: string; message: string } }
const approved: Answer = { data: { uid: 'a', approval: 'approved', role: 'resident' }, error: null }
const denied = (code: string): Answer => ({ data: null, error: { code, message: '' } })
let api: ReturnType<typeof useApi>
const seen: string[] = []

function Probe() {
  const session = useSession()
  const current = useApi()
  useEffect(() => {
    api = current
  }, [current])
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
  signOut.mockClear()
  rpc.mockReset().mockResolvedValue(approved)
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
  expect(rpc).toHaveBeenCalledTimes(1)
})

it('이메일 인증 전이면 인증되지 않은 것으로 본다', async () => {
  await emit('SIGNED_IN', 'a', false)
  expect(screen.getByText('a@example.com approved false')).toBeTruthy()
})

it('계정 정보를 읽지 못하면 승인 대기로 본다', async () => {
  rpc.mockResolvedValue(denied('offline'))
  await emit('SIGNED_IN', 'a')
  expect(screen.getByText('a@example.com pending true')).toBeTruthy()
})

it('읽는 사이에 로그아웃하면 이전 결과를 버린다', async () => {
  let finish = (_answer: Answer) => {}
  rpc.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  await emit('SIGNED_IN', 'a')
  await emit('SIGNED_OUT')
  await act(async () => finish(approved))
  expect(screen.getByText('signedOut')).toBeTruthy()
})

it('이용하는 중에 정지되면 다음 요청 때 화면도 바뀐다', async () => {
  await emit('SIGNED_IN', 'a')
  rpc.mockImplementation(async (name: string) => (name === 'me' ? { data: { uid: 'a', approval: 'suspended', role: 'resident' }, error: null } : denied('PT403')))
  await act(async () => expect(api.household()).rejects.toEqual(expect.objectContaining({ code: 'forbidden' })))
  expect(await screen.findByText('a@example.com suspended true')).toBeTruthy()
})

it('서버가 로그인을 끊었으면 이 기기에서도 로그아웃한다', async () => {
  await emit('SIGNED_IN', 'a')
  rpc.mockResolvedValue(denied('PT401'))
  await act(async () => expect(api.household()).rejects.toBeInstanceOf(ApiError))
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
})

it('서버 오류의 내용을 그대로 옮기지 않는다', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'relation private.members' } })
  await expect(api.household()).rejects.not.toThrow(/private/)
})
