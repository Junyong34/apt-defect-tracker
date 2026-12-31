import { useMemo, useState, type ReactNode } from 'react'
import type { AuthActions } from '../api/types'
import { ApiContext, AuthContext } from '../api/context'
import { ApiError } from '../api/ApiError'
import type { Session } from '../auth/access'
import { SessionContext } from '../auth/SessionContext'
import { todayInSeoul } from '../domain/format'
import { QUICK_RELATION } from '../domain/types'
import { parseUnitRequest } from '../domain/validate'
import { createDemoApi } from './demoApi'
import { DemoContext } from './DemoContext'
import { createDemoDb, demoUids, type DemoDb } from './fixtures'

/** 비밀번호를 아직 정하지 않은 사람. 초안에서는 비밀번호를 저장하지 않는다. */
const newUids = new Set<string | null>()

function sessionOf(db: DemoDb, uid: string | null): Session {
  const member = db.members.find((m) => m.uid === uid)
  if (!member) return { status: 'signedOut' }
  const { email, emailVerified, quickCode, approval, role } = member
  return { status: 'signedIn', email, emailVerified, needsPassword: newUids.has(uid), isQuick: quickCode !== null, account: { approval, role } }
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
          quickCode: null,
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
      quickSignUp: async ({ dong, ho, nickname }) => {
        const unit = db.units.find((u) => u.dong === dong && u.ho === ho)
        if (!unit) throw new ApiError('invalid', '단지에 없는 동·호수입니다.')
        const newUid = crypto.randomUUID()
        db.members.push({
          uid: newUid,
          email: null,
          quickCode: String(1000 + Math.floor(Math.random() * 9000)),
          name: nickname,
          relation: QUICK_RELATION,
          role: 'resident',
          approval: 'pending',
          emailVerified: true,
          unitId: null,
          unitRequest: { dong, ho, planType: unit.planType, mirrored: null },
          reason: '',
          requestedOn: todayInSeoul(),
        })
        viewAs(newUid)
      },
      // 초안에서는 간편번호를 저장하지 않으므로 확인하지 않는다.
      quickSignIn: async ({ dong, ho, nickname }) => {
        const unit = db.units.find((u) => u.dong === dong && u.ho === ho)
        const member = db.members.find((m) => m.quickCode && unit && m.unitId === unit.id && m.name === nickname)
        if (!member) throw new ApiError('invalid', '동·호수, 카페 닉네임과 간편번호를 확인해 주세요. 가입 신청 중이라면 승인 후 다시 시도해 주세요.')
        viewAs(member.uid)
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
