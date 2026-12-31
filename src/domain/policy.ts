import type { Defect, Member, PlanType } from './types'

/**
 * 누가 무엇을 할 수 있는지 정하는 규칙. 화면이 아니라 데이터를 내주는 쪽에서 쓴다.
 * DB 함수(supabase/migrations)도 같은 규칙을 지켜야 하고, 두 쪽을 같은 시험으로 확인한다.
 * actor는 반드시 서버가 DB에서 읽은 값이어야 한다. 요청에 담긴 값으로 만들지 않는다.
 */
export type Actor = Pick<Member, 'uid' | 'role' | 'approval' | 'emailVerified' | 'unitId'> & {
  /** 연결된 호수의 평면 타입. 가입할 때 고른 값이 아니라 호수에 저장된 값이다. */
  planType: PlanType | null
}

/** public: 로그인 전에도 쓰는 기능, member: 이메일 인증까지 마친 계정, resident: 승인된 계정, admin: 승인된 관리자와 최고 관리자, superAdmin: 승인된 최고 관리자 */
export type Level = 'public' | 'member' | 'resident' | 'admin' | 'superAdmin'

const isAdmin = ({ role }: Pick<Actor, 'role'>) => role === 'admin' || role === 'superAdmin'

type Target = Pick<Defect, 'scope' | 'unitId' | 'authorUid' | 'review' | 'planType' | 'deletedOn'>

export function meetsLevel<T extends Omit<Actor, 'planType'>>(actor: T | null, level: Level): actor is T {
  if (!actor?.emailVerified) return false
  if (level === 'member') return true
  if (actor.approval !== 'approved') return false
  if (level === 'resident') return true
  return level === 'admin' ? isAdmin(actor) : actor.role === 'superAdmin'
}

const isOwnUnit = (actor: Actor, defect: Target) =>
  defect.scope === 'unit' && actor.unitId !== null && defect.unitId === actor.unitId

const isSameType = (actor: Actor, defect: Target) =>
  defect.scope === 'type' && actor.planType !== null && defect.planType === actor.planType

export function canRead(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident') || defect.deletedOn !== null) return false
  // 남의 집 하자는 최고 관리자만 본다. 관리자는 공용부 글만 승인하려고 본다.
  if (defect.scope === 'unit') return actor.role === 'superAdmin' || isOwnUnit(actor, defect)
  if (isAdmin(actor)) return true
  if (defect.authorUid === actor.uid) return true
  return defect.review === 'approved' && (defect.scope === 'common' || isSameType(actor, defect))
}

/** 관리자도 남의 글 내용은 고치지 못한다. */
export function canEdit(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident') || defect.deletedOn !== null) return false
  return isOwnUnit(actor, defect) || (defect.scope !== 'unit' && defect.authorUid === actor.uid)
}

/** 세대 하자는 그 집 입주민, 공용부 하자는 관리자가 처리 상태를 바꾼다. */
export function canSetStatus(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident') || defect.deletedOn !== null) return false
  if (defect.scope === 'unit') return isOwnUnit(actor, defect)
  // 타입 글은 집마다 처리 상태가 달라 하나로 정하지 않는다.
  return defect.scope === 'common' && isAdmin(actor) && defect.review === 'approved'
}

/** 같은 타입의 다른 호수만 '우리 집도 있어요'를 누른다. */
export function canMarkSame(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident') || defect.review !== 'approved' || defect.deletedOn !== null) return false
  return actor.unitId !== null && defect.unitId !== actor.unitId && isSameType(actor, defect)
}

/** 세대 글은 그 집 사람, 공용부 글은 공개되기 전의 글쓴이만 지운다. 관리자라는 이유로는 지우거나 되살리지 못한다. */
const ownsForDelete = (actor: Actor, defect: Target) =>
  isOwnUnit(actor, defect) || (defect.scope !== 'unit' && defect.authorUid === actor.uid && defect.review !== 'approved')

export function canDelete(actor: Actor | null, defect: Target): boolean {
  return meetsLevel(actor, 'resident') && defect.deletedOn === null && ownsForDelete(actor, defect)
}

export function canRestore(actor: Actor | null, defect: Target): boolean {
  return meetsLevel(actor, 'resident') && defect.deletedOn !== null && ownsForDelete(actor, defect)
}

type Person = Pick<Member, 'uid' | 'role'>

/** 정지, 정지 해제, 이사 처리. 관리자는 일반 회원만, 최고 관리자는 모두 다룬다. */
export function canManageMember(actor: Omit<Actor, 'planType'> | null, member: Person): boolean {
  return meetsLevel(actor, 'superAdmin') || (meetsLevel(actor, 'admin') && member.role === 'resident')
}

/** 가입과 호수 변경 신청의 승인·반려. 자기 신청을 스스로 승인하면 아무 집이나 자기 집으로 만들 수 있다. */
export function canDecideRequest(actor: Omit<Actor, 'planType'> | null, member: Person): boolean {
  return meetsLevel(actor, 'admin') && actor.uid !== member.uid
}
