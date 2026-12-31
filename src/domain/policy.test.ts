// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { canEdit, canRead, canSetStatus, meetsLevel, type Actor } from './policy'

const actor = (extra: Partial<Actor> = {}): Actor => ({
  uid: 'me',
  role: 'resident',
  approval: 'approved',
  emailVerified: true,
  unitId: 'unit-1',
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

const unit = (unitId: string | null, authorUid = 'other') => ({ scope: 'unit' as const, unitId, authorUid, review: null })
const common = (review: 'pending' | 'approved' | 'rejected', authorUid = 'other') => ({ scope: 'common' as const, unitId: null, authorUid, review })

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
}
type TargetName = keyof typeof targets
const names = Object.keys(targets) as TargetName[]
const mineCommon: TargetName[] = ['내 공용부 승인됨', '내 공용부 대기', '내 공용부 반려']

describe('승인된 사람이 아니면 어떤 글도 다루지 못한다', () => {
  for (const [who, blockedActor] of blocked) {
    it.each(names)(`${who} → %s`, (name) => {
      const rules = [canRead, canEdit, canSetStatus].map((rule) => rule(blockedActor, targets[name]))
      expect(rules).toEqual([false, false, false])
    })
    it(`${who}: 입주민, 관리자 단계를 넘지 못한다`, () => {
      expect([meetsLevel(blockedActor, 'resident'), meetsLevel(blockedActor, 'admin')]).toEqual([false, false])
    })
  }
})

describe.each<{ who: string; as: Actor; read: TargetName[]; edit: TargetName[]; status: TargetName[] }>([
  {
    who: '입주민',
    as: actor(),
    read: ['우리 집, 가족이 씀', '공용부 승인됨', ...mineCommon],
    edit: ['우리 집, 가족이 씀', ...mineCommon],
    status: ['우리 집, 가족이 씀'],
  },
  // 호수가 null인 회원과 null인 글이 서로 같다고 판단되면 안 된다.
  { who: '호수가 없는 입주민', as: actor({ unitId: null }), read: ['공용부 승인됨', ...mineCommon], edit: mineCommon, status: [] },
  { who: '관리자', as: actor({ role: 'admin', unitId: null }), read: names, edit: mineCommon, status: ['공용부 승인됨', '내 공용부 승인됨'] },
])('$who', ({ as, read, edit, status }) => {
  it.each(names)('%s', (name) => {
    const target = targets[name]
    expect({ read: canRead(as, target), edit: canEdit(as, target), status: canSetStatus(as, target) }).toEqual({
      read: read.includes(name),
      edit: edit.includes(name),
      status: status.includes(name),
    })
  })
})

it('입주민은 관리자 단계를 넘지 못한다', () => {
  expect(meetsLevel(actor(), 'admin')).toBe(false)
})
