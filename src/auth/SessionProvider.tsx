import type { SupabaseClient, User } from '@supabase/supabase-js'
import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { ApiError } from '../api/ApiError'
import { ApiContext, AuthContext, unavailableApi, unavailableAuth } from '../api/context'
import { createSupabaseApi } from '../api/supabaseApi'
import { createSupabaseAuth } from '../api/supabaseAuth'
import { supabase } from '../lib/supabase'
import type { Account, Session } from './access'
import { SessionContext } from './SessionContext'

const unapproved: Account = { approval: 'pending', role: 'resident' }

const identityOf = (user: User) => ({
  email: user.email ?? null,
  // 빠른 가입은 이메일 대신 관리자가 카페 댓글로 확인한다. 회원에게 연결되지 않은 익명 세션은 로그인으로 치지 않는다.
  emailVerified: Boolean(user.email_confirmed_at) || user.is_anonymous === true,
  needsPassword: user.user_metadata?.needsPassword === true,
  isQuick: user.is_anonymous === true,
})

function connect(client: SupabaseClient, setSession: Dispatch<SetStateAction<Session>>) {
  let currentUid: string | null = null
  let isAnonymous = false
  /** 빠른 가입이나 로그인을 처리하는 중 */
  let isLinking = false

  const refresh = async () => {
    if (!currentUid) return
    try {
      await api.me()
    } catch (cause) {
      // 비밀번호나 간편번호를 바꾸는 등으로 서버가 이 로그인을 끊었다.
      const isCut = cause instanceof ApiError && (cause.code === 'unauthenticated' || (isAnonymous && cause.code === 'forbidden'))
      if (isCut) await client.auth.signOut({ scope: 'local' })
    }
  }

  const api = createSupabaseApi(client, {
    onMe: ({ uid, approval, role }) =>
      setSession((prev) => {
        // 빠른 가입은 기기마다 로그인이 달라 회원의 uid와 같지 않다.
        if (prev.status !== 'signedIn' || (!isAnonymous && currentUid !== uid)) return prev
        const isSame = prev.account.approval === approval && prev.account.role === role
        return isSame ? prev : { ...prev, account: { approval, role } }
      }),
    onDenied: () => void refresh(),
  })

  const auth = createSupabaseAuth(client, location.origin, {
    onWaiting: (email) => {
      // 인증 전에는 Supabase가 로그인시키지 않는다. 메일을 기다리는 화면만 띄운다.
      if (!currentUid) setSession(email ? { status: 'signedIn', email, emailVerified: false, account: unapproved } : { status: 'signedOut' })
    },
    onQuick: (state) => {
      isLinking = state === 'started'
      if (state === 'linked') void client.auth.getSession().then(({ data }) => data.session && enter(data.session.user))
    },
  })

  const enter = (user: User) => {
    currentUid = user.id
    isAnonymous = user.is_anonymous === true
    // 익명 세션은 회원에게 연결됐는지 알기 전까지 화면을 비우지 않는다. 적던 내용이 사라진다.
    setSession((prev) => (isAnonymous && prev.status === 'signedOut' ? prev : { status: 'loading' }))
    // 처음 들어온 사람이면 이때 가입 신청이 접수된다.
    void api
      .me()
      .then(
        ({ approval, role }): Account => ({ approval, role }),
        // 계정 정보를 읽지 못하면 권한을 주지 않는다.
        (cause: unknown) => (user.is_anonymous && cause instanceof ApiError && cause.code === 'forbidden' ? null : unapproved),
      )
      .then((account) => {
        // 읽는 사이에 로그아웃하거나 계정을 바꿨다면 이전 결과를 버린다.
        if (currentUid !== user.id) return
        if (account) setSession({ status: 'signedIn', ...identityOf(user), account })
        // 어느 회원에게도 연결되지 않은 익명 세션이다.
        else void client.auth.signOut({ scope: 'local' })
      })
  }

  const start = () => {
    const { data } = client.auth.onAuthStateChange((_event, authSession) => {
      const user = authSession?.user
      if (!user) {
        currentUid = null
        setSession({ status: 'signedOut' })
        return
      }
      // 연결이 끝나면 onQuick이 들어오게 한다.
      if (user.is_anonymous && isLinking) return
      // 토큰 갱신이나 탭 전환 때도 불린다. 같은 사람이면 화면을 비우지 않아야 쓰던 글이 남는다.
      if (currentUid === user.id) {
        setSession((prev) => (prev.status === 'signedIn' ? { ...prev, ...identityOf(user) } : prev))
        return
      }
      enter(user)
    })
    // 승인을 기다리다 돌아왔을 때 새로고침하지 않아도 바뀐 상태가 보인다.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      currentUid = null
      data.subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }

  return { api, auth, start }
}

const disconnected = { api: unavailableApi, auth: unavailableAuth, start: () => undefined }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(supabase ? { status: 'loading' } : { status: 'signedOut' })
  const [{ api, auth, start }] = useState(() => (supabase ? connect(supabase, setSession) : disconnected))
  useEffect(start, [start])

  return (
    <SessionContext value={session}>
      <AuthContext value={auth}>
        <ApiContext value={api}>{children}</ApiContext>
      </AuthContext>
    </SessionContext>
  )
}
