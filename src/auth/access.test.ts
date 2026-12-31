import { describe, expect, it } from 'vitest'
import { resolveAccess, type Account, type Area, type Session } from './access'

const signedIn = (approval: Account['approval'], role: Account['role'], emailVerified = true, needsPassword = false): Session => ({
  status: 'signedIn',
  emailVerified,
  needsPassword,
  email: null,
  account: { approval, role },
})

const sessions: Record<string, { session: Session; allowed: Area[]; home: string }> = {
  로그아웃: { session: { status: 'signedOut' }, allowed: ['guest'], home: '/login' },
  '승인 대기 입주민': { session: signedIn('pending', 'resident'), allowed: ['password', 'pending'], home: '/pending' },
  '거절된 입주민': { session: signedIn('rejected', 'resident'), allowed: ['password', 'pending'], home: '/pending' },
  '승인 대기 관리자': { session: signedIn('pending', 'admin'), allowed: ['password', 'pending'], home: '/pending' },
  '정지된 입주민': { session: signedIn('suspended', 'resident'), allowed: ['password', 'pending'], home: '/pending' },
  '정지된 관리자': { session: signedIn('suspended', 'admin'), allowed: ['password', 'pending'], home: '/pending' },
  '빠른 가입 승인 대기': { session: { ...signedIn('pending', 'resident'), isQuick: true } as Session, allowed: ['pending'], home: '/pending' },
  '승인된 빠른 가입': { session: { ...signedIn('approved', 'resident'), isQuick: true } as Session, allowed: ['resident'], home: '/' },
  '이메일 미인증': { session: signedIn('approved', 'admin', false), allowed: ['verify'], home: '/verify-email' },
  '비밀번호를 정하기 전': { session: signedIn('pending', 'resident', true, true), allowed: ['password'], home: '/new-password' },
  '비밀번호를 정하기 전의 승인된 사람': { session: signedIn('approved', 'superAdmin', true, true), allowed: ['password'], home: '/new-password' },
  '승인된 입주민': { session: signedIn('approved', 'resident'), allowed: ['password', 'resident'], home: '/' },
  '승인된 관리자': { session: signedIn('approved', 'admin'), allowed: ['password', 'admin', 'resident'], home: '/admin' },
  '승인된 최고 관리자': { session: signedIn('approved', 'superAdmin'), allowed: ['password', 'superAdmin', 'admin', 'resident'], home: '/admin' },
  '정지된 최고 관리자': { session: signedIn('suspended', 'superAdmin'), allowed: ['password', 'pending'], home: '/pending' },
}

const areas: Area[] = ['guest', 'verify', 'password', 'pending', 'resident', 'admin', 'superAdmin']

describe('resolveAccess', () => {
  for (const [name, { session, allowed, home }] of Object.entries(sessions)) {
    it.each(areas)(`${name} → %s`, (area) => {
      // 자기보다 높은 단계의 화면은 있다는 사실도 알리지 않는다.
      const isHidden = (['승인된 입주민', '승인된 빠른 가입'].includes(name) && ['admin', 'superAdmin'].includes(area)) || (name === '승인된 관리자' && area === 'superAdmin')
      const denied = isHidden ? { kind: 'notFound' } : { kind: 'redirect', to: home }
      expect(resolveAccess(session, area)).toEqual(allowed.includes(area) ? { kind: 'allow' } : denied)
    })
  }

  it.each(areas)('확인 중에는 %s 영역을 열지 않는다', (area) => {
    expect(resolveAccess({ status: 'loading' }, area)).toEqual({ kind: 'loading' })
  })
})
