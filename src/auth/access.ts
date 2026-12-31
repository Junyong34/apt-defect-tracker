import { paths } from '../app/paths'
import type { Approval, Role } from '../domain/types'

export type Account = { approval: Approval; role: Role }

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; email: string | null; emailVerified: boolean; account: Account }

export type Area = 'guest' | 'verify' | 'pending' | 'resident' | 'admin'

export type Access = { kind: 'loading' } | { kind: 'allow' } | { kind: 'notFound' } | { kind: 'redirect'; to: string }

function homeOf(session: Exclude<Session, { status: 'loading' }>): { area: Area; path: string } {
  if (session.status === 'signedOut') return { area: 'guest', path: paths.login }
  if (!session.emailVerified) return { area: 'verify', path: paths.verifyEmail }
  if (session.account.approval !== 'approved') return { area: 'pending', path: paths.pending }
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
  // 관리자는 입주민 화면도 볼 수 있다.
  if (home.area === 'admin' && area === 'resident') return { kind: 'allow' }
  // 입주민에게는 관리자 화면이 있다는 사실도 알리지 않는다.
  if (home.area === 'resident' && area === 'admin') return { kind: 'notFound' }
  return { kind: 'redirect', to: home.path }
}
