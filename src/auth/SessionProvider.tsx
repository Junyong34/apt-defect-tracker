import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext, unavailableAuth } from '../api/context'
import type { AuthActions } from '../api/types'
import { supabase } from '../lib/supabase'
import type { Account, Session } from './access'
import { loadAccount } from './account'
import { SessionContext } from './SessionContext'

const unapproved: Account = { approval: 'pending', role: 'resident' }

// 로그인과 가입은 Supabase 프로젝트를 만든 뒤 연결한다.
const authActions: AuthActions = {
  ...unavailableAuth,
  signOut: async () => {
    // 기본값은 모든 기기에서 로그아웃이므로 이 기기만 지정한다.
    const result = await supabase?.auth.signOut({ scope: 'local' })
    if (result?.error) throw result.error
  },
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(supabase ? { status: 'loading' } : { status: 'signedOut' })

  useEffect(() => {
    if (!supabase) return
    let currentUid: string | null = null
    let isActive = true
    const { data } = supabase.auth.onAuthStateChange((_event, authSession) => {
      const user = authSession?.user
      if (!user) {
        currentUid = null
        setSession({ status: 'signedOut' })
        return
      }
      const identity = { email: user.email ?? null, emailVerified: Boolean(user.email_confirmed_at) }
      // 토큰 갱신이나 탭 전환 때도 불린다. 같은 사람이면 화면을 비우지 않아야 쓰던 글이 남는다.
      if (currentUid === user.id) {
        setSession((prev) => (prev.status === 'signedIn' ? { ...prev, ...identity } : prev))
        return
      }
      currentUid = user.id
      setSession({ status: 'loading' })
      void loadAccount(user.id)
        // 계정 정보를 읽지 못하면 권한을 주지 않는다.
        .catch(() => unapproved)
        .then((account) => {
          // 읽는 사이에 로그아웃하거나 계정을 바꿨다면 이전 결과를 버린다.
          if (isActive && currentUid === user.id) setSession({ status: 'signedIn', ...identity, account })
        })
    })
    return () => {
      isActive = false
      data.subscription.unsubscribe()
    }
  }, [])

  return (
    <SessionContext value={session}>
      <AuthContext value={authActions}>{children}</AuthContext>
    </SessionContext>
  )
}
