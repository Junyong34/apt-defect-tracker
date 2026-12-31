import type { Defect, Member } from './types'

/**
 * 누가 무엇을 할 수 있는지 정하는 규칙. 화면이 아니라 데이터를 내주는 쪽에서 쓴다.
 * Cloudflare Worker를 만들 때도 이 파일을 그대로 쓴다.
 * actor는 반드시 서버가 DB에서 읽은 값이어야 한다. 요청에 담긴 값으로 만들지 않는다.
 */
export type Actor = Pick<Member, 'uid' | 'role' | 'approval' | 'emailVerified' | 'unitId'>

/** member: 이메일 인증까지 마친 계정, resident: 승인된 계정, admin: 승인된 관리자 */
export type Level = 'member' | 'resident' | 'admin'

type Target = Pick<Defect, 'scope' | 'unitId' | 'authorUid' | 'review'>

export function meetsLevel(actor: Actor | null, level: Level): actor is Actor {
  if (!actor?.emailVerified) return false
  if (level === 'member') return true
  if (actor.approval !== 'approved') return false
  return level === 'resident' || actor.role === 'admin'
}

const isOwnUnit = (actor: Actor, defect: Target) =>
  defect.scope === 'unit' && actor.unitId !== null && defect.unitId === actor.unitId

export function canRead(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident')) return false
  if (actor.role === 'admin' || isOwnUnit(actor, defect)) return true
  return defect.scope === 'common' && (defect.review === 'approved' || defect.authorUid === actor.uid)
}

/** 관리자도 남의 글 내용은 고치지 못한다. */
export function canEdit(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident')) return false
  return isOwnUnit(actor, defect) || (defect.scope === 'common' && defect.authorUid === actor.uid)
}

/** 세대 하자는 그 집 입주민, 공용부 하자는 관리자가 처리 상태를 바꾼다. */
export function canSetStatus(actor: Actor | null, defect: Target): boolean {
  if (!meetsLevel(actor, 'resident')) return false
  if (defect.scope === 'unit') return isOwnUnit(actor, defect)
  return actor.role === 'admin' && defect.review === 'approved'
}
