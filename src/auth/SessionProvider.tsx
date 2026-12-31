import type { SupabaseClient, User } from '@supabase/supabase-js'
import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { ApiError } from '../api/ApiError'
import { ApiContext, AuthContext, PhotosReadyContext, unavailableApi, unavailableAuth } from '../api/context'
import { createSupabaseApi } from '../api/supabaseApi'
import { createSupabaseAuth } from '../api/supabaseAuth'
import { supabase } from '../lib/supabase'
import type { Account, Session } from './access'
import { SessionContext } from './SessionContext'

const unapproved: Account = { approval: 'pending', role: 'resident' }

const identityOf = (user: User) => ({
  email: user.email ?? null,
  emailVerified: Boolean(user.email_confirmed_at),
  needsPassword: user.user_metadata?.needsPassword === true,
})

function connect(client: SupabaseClient, setSession: Dispatch<SetStateAction<Session>>) {
  let currentUid: string | null = null

  const refresh = async () => {
    if (!currentUid) return
    try {
      await api.me()
    } catch (cause) {
      // 비밀번호를 바꾸는 등으로 서버가 이 로그인을 끊었다.
      if (cause instanceof ApiError && cause.code === 'unauthenticated') await client.auth.signOut({ scope: 'local' })
    }
  }

  const api = createSupabaseApi(client, {
    onMe: ({ uid, approval, role }) =>
      setSession((prev) => {
        if (prev.status !== 'signedIn' || currentUid !== uid) return prev
        const isSame = prev.account.approval === approval && prev.account.role === role
        return isSame ? prev : { ...prev, account: { approval, role } }
      }),
    onDenied: () => void refresh(),
  })

  const auth = createSupabaseAuth(client, location.origin, (email) => {
    // 인증 전에는 Supabase가 로그인시키지 않는다. 메일을 기다리는 화면만 띄운다.
    if (!currentUid) setSession(email ? { status: 'signedIn', email, emailVerified: false, account: unapproved } : { status: 'signedOut' })
  })

  const start = () => {
    let isActive = true
    const { data } = client.auth.onAuthStateChange((_event, authSession) => {
      const user = authSession?.user
      if (!user) {
        currentUid = null
        setSession({ status: 'signedOut' })
        return
      }
      // 토큰 갱신이나 탭 전환 때도 불린다. 같은 사람이면 화면을 비우지 않아야 쓰던 글이 남는다.
      if (currentUid === user.id) {
        setSession((prev) => (prev.status === 'signedIn' ? { ...prev, ...identityOf(user) } : prev))
        return
      }
      currentUid = user.id
      setSession({ status: 'loading' })
      // 처음 들어온 사람이면 이때 가입 신청이 접수된다.
      api
        .me()
        .then(
          ({ approval, role }): Account => ({ approval, role }),
          // 계정 정보를 읽지 못하면 권한을 주지 않는다.
          () => unapproved,
        )
        .then((account) => {
          // 읽는 사이에 로그아웃하거나 계정을 바꿨다면 이전 결과를 버린다.
          if (isActive && currentUid === user.id) setSession({ status: 'signedIn', ...identityOf(user), account })
        })
    })
    // 승인을 기다리다 돌아왔을 때 새로고침하지 않아도 바뀐 상태가 보인다.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      isActive = false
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
        <ApiContext value={api}>
          <PhotosReadyContext value={false}>{children}</PhotosReadyContext>
        </ApiContext>
      </AuthContext>
    </SessionContext>
  )
}
