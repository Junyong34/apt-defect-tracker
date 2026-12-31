import { useMemo, useState, type ReactNode } from 'react'
import type { AuthActions } from '../api/types'
import { ApiContext, AuthContext } from '../api/context'
import { ApiError } from '../api/ApiError'
import type { Session } from '../auth/access'
import { SessionContext } from '../auth/SessionContext'
import { todayInSeoul } from '../domain/format'
import { parseUnitRequest } from '../domain/validate'
import { createDemoApi } from './demoApi'
import { DemoContext } from './DemoContext'
import { createDemoDb, demoUids, type DemoDb } from './fixtures'

/** 비밀번호를 아직 정하지 않은 사람. 초안에서는 비밀번호를 저장하지 않는다. */
const newUids = new Set<string | null>()

function sessionOf(db: DemoDb, uid: string | null): Session {
  const member = db.members.find((m) => m.uid === uid)
  if (!member) return { status: 'signedOut' }
  const { email, emailVerified, approval, role } = member
  return { status: 'signedIn', email, emailVerified, needsPassword: newUids.has(uid), account: { approval, role } }
}

export function DemoProvider({ viewer = null, db: givenDb, children }: { viewer?: string | null; db?: DemoDb; children: ReactNode }) {
  const [db] = useState(() => givenDb ?? createDemoDb())
  const [uid, setUid] = useState(viewer)
  const [session, setSession] = useState(() => sessionOf(db, uid))

  const { api, auth, view } = useMemo(() => {
    const refresh = (nextUid: string | null) =>
      setSession((previous) => {
        const next = sessionOf(db, nextUid)
        return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
      })
    const viewAs = (nextUid: string | null) => {
      setUid(nextUid)
      refresh(nextUid)
    }
    const authActions: AuthActions = {
      // 초안에서는 비밀번호를 확인하지 않는다. 등록된 이메일이면 그 사람으로, 아니면 기본 입주민으로 들어간다.
      signIn: async (email) => viewAs(db.members.find((m) => m.email === email)?.uid ?? demoUids.residentA),
      signUp: async ({ email, name, relation, unit }) => {
        if (db.members.some((m) => m.email === email)) throw new ApiError('conflict', '이미 가입한 이메일입니다.')
        const unitRequest = parseUnitRequest(unit)
        if (!db.units.some((u) => u.dong === unitRequest.dong && u.ho === unitRequest.ho)) throw new ApiError('invalid', '단지에 없는 동·호수입니다.')
        const newUid = crypto.randomUUID()
        db.members.push({
          uid: newUid,
          email,
          name,
          relation,
          role: 'resident',
          approval: 'pending',
          emailVerified: false,
          unitId: null,
          unitRequest,
          reason: '',
          requestedOn: todayInSeoul(),
        })
        newUids.add(newUid)
        viewAs(newUid)
      },
      resetPassword: async () => {},
      resendEmail: async () => {},
      setPassword: async () => {
        newUids.delete(uid)
        refresh(uid)
      },
      confirmEmail: async () => {
        const member = db.members.find((m) => m.uid === uid)
        if (member) member.emailVerified = true
        refresh(uid)
      },
      signOut: async () => viewAs(null),
    }
    return { api: createDemoApi(db, uid, () => refresh(uid)), auth: authActions, view: { uid, members: db.members, viewAs } }
  }, [db, uid])

  return (
    <DemoContext value={view}>
      <SessionContext value={session}>
        <AuthContext value={auth}>
          <ApiContext value={api}>{children}</ApiContext>
        </AuthContext>
      </SessionContext>
    </DemoContext>
  )
}
