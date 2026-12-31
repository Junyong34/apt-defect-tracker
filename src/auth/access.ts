import { paths } from '../app/paths'
import type { Approval, Role } from '../domain/types'

export type Account = { approval: Approval; role: Role }

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; email: string | null; emailVerified: boolean; /** 가입하고 아직 비밀번호를 정하지 않았다. */ needsPassword?: boolean; /** 이메일과 비밀번호가 없는 빠른 가입 */ isQuick?: boolean; account: Account }

export type Area = 'guest' | 'verify' | 'password' | 'pending' | 'resident' | 'admin' | 'superAdmin'

export type Access = { kind: 'loading' } | { kind: 'allow' } | { kind: 'notFound' } | { kind: 'redirect'; to: string }

/** 낮은 단계부터 */
const approvedAreas: Area[] = ['resident', 'admin', 'superAdmin']

function homeOf(session: Exclude<Session, { status: 'loading' }>): { area: Area; path: string } {
  if (session.status === 'signedOut') return { area: 'guest', path: paths.login }
  if (!session.emailVerified) return { area: 'verify', path: paths.verifyEmail }
  if (session.needsPassword) return { area: 'password', path: paths.newPassword }
  if (session.account.approval !== 'approved') return { area: 'pending', path: paths.pending }
  if (session.account.role === 'superAdmin') return { area: 'superAdmin', path: paths.admin }
  if (session.account.role === 'admin') return { area: 'admin', path: paths.admin }
  return { area: 'resident', path: paths.home }
}

/**
 * 화면 접근만 판단한다. 브라우저 코드는 우회할 수 있으므로
 * 실제 데이터 보호는 반드시 서버 쪽 규칙이 따로 맡아야 한다.
 */
export function resolveAccess(session: Session, area: Area): Access {
  if (session.status === 'loading') return { kind: 'loading' }
  const home = homeOf(session)
  if (home.area === area) return { kind: 'allow' }
  // 재설정 메일의 링크를 누르면 로그인된 채로 비밀번호 화면에 온다. 승인 상태와 상관없이 연다.
  if (area === 'password' && session.status === 'signedIn' && session.emailVerified && !session.isQuick) return { kind: 'allow' }
  // 승인된 사람은 자기보다 낮은 단계의 화면도 본다. 높은 단계의 화면은 있다는 사실도 알리지 않는다.
  const [own, wanted] = [approvedAreas.indexOf(home.area), approvedAreas.indexOf(area)]
  if (own >= 0 && wanted >= 0) return { kind: own > wanted ? 'allow' : 'notFound' }
  return { kind: 'redirect', to: home.path }
}
