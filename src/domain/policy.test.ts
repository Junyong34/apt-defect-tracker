// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { canDelete, canEdit, canMarkSame, canRead, canRestore, canSetStatus, meetsLevel, restoreDaysLeft, type Actor } from './policy'

const actor = (extra: Partial<Actor> = {}): Actor => ({
  uid: 'me',
  role: 'resident',
  approval: 'approved',
  emailVerified: true,
  unitId: 'unit-1',
  planType: '74A',
  ...extra,
})

const blocked: [string, Actor | null][] = [
  ['로그아웃', null],
  ['이메일 미인증', actor({ emailVerified: false })],
  ['승인 대기', actor({ approval: 'pending' })],
  ['반려', actor({ approval: 'rejected' })],
  ['정지', actor({ approval: 'suspended' })],
  ['이메일 미인증 관리자', actor({ role: 'admin', emailVerified: false })],
  ['승인 대기 관리자', actor({ role: 'admin', approval: 'pending' })],
  ['정지된 관리자', actor({ role: 'admin', approval: 'suspended' })],
]

const unit = (unitId: string | null, authorUid = 'other') => ({ scope: 'unit' as const, unitId, authorUid, review: null, planType: null, deletedOn: null })
const common = (review: 'pending' | 'approved' | 'rejected', authorUid = 'other') => ({ scope: 'common' as const, unitId: null, authorUid, review, planType: null, deletedOn: null })
const type = (planType: '74A' | '59A' | null, extra: object = {}) => ({ scope: 'type' as const, unitId: 'unit-2', authorUid: 'other', review: 'approved' as const, planType, deletedOn: null, ...extra })

const targets = {
  '우리 집, 가족이 씀': unit('unit-1'),
  '남의 집': unit('unit-2'),
  '이사 전 내가 쓴 남의 집 글': unit('unit-2', 'me'),
  '호수가 빠진 글': unit(null),
  '공용부 승인됨': common('approved'),
  '공용부 대기': common('pending'),
  '공용부 반려': common('rejected'),
  '내 공용부 승인됨': common('approved', 'me'),
  '내 공용부 대기': common('pending', 'me'),
  '내 공용부 반려': common('rejected', 'me'),
  '같은 타입': type('74A'),
  '같은 타입 대기': type('74A', { review: 'pending' }),
  '같은 타입, 가족이 씀': type('74A', { unitId: 'unit-1' }),
  '가족이 쓴 대기 타입 글': type('74A', { unitId: 'unit-1', review: 'pending' }),
  '다른 타입': type('59A'),
  '타입이 빠진 글': type(null),
}
type TargetName = keyof typeof targets
const today = '2026-12-31'
const names = Object.keys(targets) as TargetName[]
const mineCommon: TargetName[] = ['내 공용부 승인됨', '내 공용부 대기', '내 공용부 반려']

describe('승인된 사람이 아니면 어떤 글도 다루지 못한다', () => {
  for (const [who, blockedActor] of blocked) {
    it.each(names)(`${who} → %s`, (name) => {
      const rules = [canRead, canEdit, canSetStatus, canMarkSame, canDelete].map((rule) => rule(blockedActor, targets[name]))
      expect(rules).toEqual([false, false, false, false, false])
      expect(canRestore(blockedActor, { ...targets[name], deletedOn: today }, today)).toBe(false)
    })
    it(`${who}: 입주민, 관리자 단계를 넘지 못한다`, () => {
      expect([meetsLevel(blockedActor, 'resident'), meetsLevel(blockedActor, 'admin')]).toEqual([false, false])
    })
  }
})

describe.each<{ who: string; as: Actor; read: TargetName[]; edit: TargetName[]; status: TargetName[]; same: TargetName[]; remove: TargetName[] }>([
  {
    who: '입주민',
    as: actor(),
    read: ['우리 집, 가족이 씀', '공용부 승인됨', ...mineCommon, '같은 타입', '같은 타입, 가족이 씀'],
    edit: ['우리 집, 가족이 씀', ...mineCommon],
    status: ['우리 집, 가족이 씀'],
    same: ['같은 타입'],
    remove: ['우리 집, 가족이 씀', '내 공용부 대기', '내 공용부 반려'],
  },
  // 호수나 타입이 null인 회원과 null인 글이 서로 같다고 판단되면 안 된다.
  { who: '호수가 없는 입주민', as: actor({ unitId: null, planType: null }), read: ['공용부 승인됨', ...mineCommon], edit: mineCommon, status: [], same: [], remove: ['내 공용부 대기', '내 공용부 반려'] },
  { who: '관리자', as: actor({ role: 'admin', unitId: null, planType: null }), read: names, edit: mineCommon, status: ['공용부 승인됨', '내 공용부 승인됨'], same: [], remove: ['내 공용부 대기', '내 공용부 반려'] },
])('$who', ({ as, read, edit, status, same, remove }) => {
  it.each(names)('%s', (name) => {
    const target = targets[name]
    expect({ read: canRead(as, target), edit: canEdit(as, target), status: canSetStatus(as, target), same: canMarkSame(as, target) }).toEqual({
      read: read.includes(name),
      edit: edit.includes(name),
      status: status.includes(name),
      same: same.includes(name),
    })
    expect(canDelete(as, target)).toBe(remove.includes(name))
  })
  it.each(names)('지운 뒤 %s: 아무도 보거나 고치지 못하고, 지울 수 있던 사람만 되살린다', (name) => {
    const target = { ...targets[name], deletedOn: today }
    expect([canRead, canEdit, canSetStatus, canMarkSame, canDelete].map((rule) => rule(as, target))).toEqual([false, false, false, false, false])
    expect(canRestore(as, target, today)).toBe(remove.includes(name))
    expect(canRestore(as, targets[name], today)).toBe(false)
  })
})

it('입주민은 관리자 단계를 넘지 못한다', () => {
  expect(meetsLevel(actor(), 'admin')).toBe(false)
})

it('지운 지 30일이 되면 되살릴 수 없다', () => {
  const deleted = (deletedOn: string) => ({ ...unit('unit-1'), deletedOn })
  expect(restoreDaysLeft('2026-12-31', today)).toBe(30)
  expect(canRestore(actor(), deleted('2026-12-02'), today)).toBe(true)
  expect(canRestore(actor(), deleted('2026-12-01'), today)).toBe(false)
})
