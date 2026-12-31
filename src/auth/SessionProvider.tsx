import { onAuthStateChanged, signOut } from 'firebase/auth'
import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext, unavailableAuth } from '../api/context'
import type { AuthActions } from '../api/types'
import { auth } from '../lib/firebase'
import type { Account, Session } from './access'
import { loadAccount } from './account'
import { SessionContext } from './SessionContext'

const unapproved: Account = { approval: 'pending', role: 'resident' }

// 로그인과 가입은 Firebase 프로젝트를 만든 뒤 연결한다.
const authActions: AuthActions = { ...unavailableAuth, signOut: async () => void (auth && (await signOut(auth))) }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(auth ? { status: 'loading' } : { status: 'signedOut' })

  useEffect(() => {
    if (!auth) return
    let currentUid: string | null = null
    let isActive = true
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      currentUid = user?.uid ?? null
      if (!user) {
        setSession({ status: 'signedOut' })
        return
      }
      setSession({ status: 'loading' })
      // 계정 정보를 읽지 못하면 권한을 주지 않는다.
      const account = await loadAccount(user.uid).catch(() => unapproved)
      // 읽는 사이에 로그아웃하거나 계정을 바꿨다면 이전 결과를 버린다.
      if (isActive && currentUid === user.uid) {
        setSession({ status: 'signedIn', email: user.email, emailVerified: user.emailVerified, account })
      }
    })
    return () => {
      isActive = false
      unsubscribe()
    }
  }, [])

  return (
    <SessionContext value={session}>
      <AuthContext value={authActions}>{children}</AuthContext>
    </SessionContext>
  )
}
