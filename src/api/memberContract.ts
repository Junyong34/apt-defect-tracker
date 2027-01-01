import { beforeEach, describe, expect, it } from 'vitest'
import type { Level } from '../domain/policy'
import type { UnitRequest } from '../domain/types'
import { PAGE_SIZE } from '../domain/page'
import type { Api, Paged } from './types'

/** 시험에 쓰는 사람. A와 A의 배우자는 같은 호수, B는 타입이 같은 다른 호수, otherType은 평면 타입이 다르다. */
export type Who = 'signedOut' | 'unverified' | 'pending' | 'rejected' | 'suspended' | 'suspendedAdmin' | 'residentA' | 'spouseA' | 'residentB' | 'otherType' | 'admin' | 'superAdmin'

export type MemberWorld = {
  as: (who: Who) => Api
  uid: Record<Who, string>
  ids: { unitA: string; /** 방향이 추정(좌우 반전)인 호수 */ guessedUnit: { dong: number; ho: number } }
}

export const request: UnitRequest = { dong: 101, ho: 1203, planType: '74A', mirrored: false }
/** 가짜 서버와 시험용 서버에 처음부터 있는 신청 */
const pendingRequest: UnitRequest = { dong: 101, ho: 1301, planType: '74A', mirrored: false }
export const code = (value: string) => expect.objectContaining({ code: value })

export type Rule<W> = { needs: Level; /** 부르기 전에 갖춰야 할 상태 */ prepare?: (world: W) => Promise<unknown>; call: (api: Api, world: W) => Promise<unknown> }

/** 첫 쪽부터 끝까지 넘겨 모은다. 쪽마다 줄 수와 쪽 번호가 맞는지도 본다. */
export async function turnPages<T>(load: (page: number) => Promise<Paged<T>>): Promise<T[]> {
  const rows: T[] = []
  for (let page = 1; ; page += 1) {
    const got = await load(page)
    expect(got.page).toBe(page)
    rows.push(...got.rows)
    if (rows.length >= got.total) {
      expect(rows).toHaveLength(got.total)
      return rows
    }
    expect(got.rows).toHaveLength(PAGE_SIZE)
  }
}

/** 지금 올라와 있는 신청을 확인하고 승인한다. */
export async function approve(api: Api, uid: string): Promise<void> {
  const row = (await api.adminMembers()).find((m) => m.uid === uid)
  await api.adminApproveMember(uid, row?.unitRequest ?? request)
}

/** 회원과 호수 기능마다 필요한 권한. 구현을 보지 않고 따로 적는다. */
export const memberRules = {
  me: { needs: 'member', call: (api) => api.me() },
  lookupUnit: { needs: 'public', call: (api) => api.lookupUnit({ dong: 101, ho: 1203 }) },
  requestUnit: { needs: 'member', call: (api) => api.requestUnit(request) },
  setDirection: { needs: 'resident', call: (api) => api.setDirection(true) },
  household: { needs: 'resident', call: (api) => api.household() },
  adminSummary: { needs: 'admin', call: (api) => api.adminSummary() },
  adminMembers: { needs: 'admin', call: (api) => api.adminMembers() },
  adminMemberPage: { needs: 'admin', call: (api) => api.adminMemberPage({}, 1) },
  adminApproveMember: { needs: 'admin', call: (api, { uid }) => api.adminApproveMember(uid.pending, pendingRequest) },
  adminRejectMember: { needs: 'admin', call: (api, { uid }) => api.adminRejectMember(uid.pending, '사유') },
  adminSuspendMember: { needs: 'admin', call: (api, { uid }) => api.adminSuspendMember(uid.residentB, '사유') },
  adminRestoreMember: { needs: 'admin', call: (api, { uid }) => api.adminRestoreMember(uid.suspended) },
  adminMoveOutMember: { needs: 'admin', call: (api, { uid }) => api.adminMoveOutMember(uid.residentB, '사유') },
  adminSetRole: { needs: 'superAdmin', call: (api, { uid }) => api.adminSetRole(uid.residentB, 'admin', '사유') },
  adminUnits: { needs: 'admin', call: (api) => api.adminUnits() },
  adminDongs: { needs: 'admin', call: (api) => api.adminDongs() },
  adminUnitPage: { needs: 'admin', call: (api) => api.adminUnitPage({}, 1) },
  adminSetUnitPlan: { needs: 'admin', call: (api, { ids }) => api.adminSetUnitPlan(ids.unitA, '74A', true, true) },
  adminLogs: { needs: 'superAdmin', call: (api) => api.adminLogs() },
  adminLogPage: { needs: 'superAdmin', call: (api) => api.adminLogPage({}, 1) },
} satisfies Partial<Record<keyof Api, Rule<MemberWorld>>>

const below = (level: Level): Who[] => {
  const noMember: Who[] = ['signedOut', 'unverified']
  const noResident: Who[] = [...noMember, 'pending', 'rejected', 'suspended', 'suspendedAdmin']
  return { public: [], member: noMember, resident: noResident, admin: [...noResident, 'residentA' as const], superAdmin: [...noResident, 'residentA' as const, 'admin' as const] }[level]
}

/** 기능과 사람을 모두 짝지어, 모자란 권한은 거절되고 알맞은 권한은 통과하는지 본다. */
export function describeRules<W extends MemberWorld>(rules: Partial<Record<keyof Api, Rule<W>>>, createWorld: () => W | Promise<W>, snapshot: (world: W) => Promise<unknown>) {
  // 바깥의 beforeEach보다 나중에 돌아야 여기서 만든 자료가 남는다.
  describe('기능별 권한', () => {
    const entries = Object.entries(rules) as [keyof Api, Rule<W>][]
    let world: W
    beforeEach(async () => {
      world = await createWorld()
    })

    describe('권한이 모자라면 기능마다 거절하고 아무것도 바꾸지 않는다', () => {
      const cases = entries.flatMap(([method, rule]) => below(rule.needs).map((who) => [method, who, rule] as const))
      it.each(cases)('%s ← %s', async (_method, who, rule) => {
        await rule.prepare?.(world)
        const before = await snapshot(world)
        await expect(rule.call(world.as(who), world)).rejects.toEqual(code(who === 'signedOut' ? 'unauthenticated' : 'forbidden'))
        expect(await snapshot(world)).toEqual(before)
      })
    })

    // 거절 시험이 '모두 거절'로 통과하는 일을 막는다.
    it.each(entries)('%s: 권한이 있으면 된다', async (_method, rule) => {
      const who = ({ public: 'signedOut', member: 'pending', resident: 'residentA', admin: 'admin', superAdmin: 'superAdmin' } as const)[rule.needs]
      await rule.prepare?.(world)
      await expect(rule.call(world.as(who), world)).resolves.not.toThrow()
    })
  })
}

/** 회원, 호수, 역할에 대한 약속. 초안용 가짜 서버와 실제 Supabase(supabase/tests)에 똑같이 돌린다. */
export function describeMemberContract(name: string, createWorld: () => MemberWorld | Promise<MemberWorld>) {
  describe(`${name}: 회원 권한 약속`, () => {
    describeRules(memberRules, createWorld, ({ as }) => Promise.all([as('admin').adminMembers(), as('admin').adminUnits(), as('superAdmin').adminLogs()]))

    let world: MemberWorld
    let a: Api
    let b: Api
    let admin: Api
    let boss: Api
    beforeEach(async () => {
      world = await createWorld()
      a = world.as('residentA')
      b = world.as('residentB')
      admin = world.as('admin')
      boss = world.as('superAdmin')
    })

    describe('관리자 목록을 쪽으로 나눠 받을 때', () => {
      it('회원은 조건에 맞는 사람만 나오고, 인증하지 않은 사람은 건수에도 들지 않는다', async () => {
        const all = await admin.adminMembers()
        const isWaiting = (m: (typeof all)[number]) => m.unitRequest !== null && ['pending', 'approved'].includes(m.approval)
        const uids = (rows: { uid: string }[]) => rows.map((m) => m.uid)
        const page = (filter: Parameters<Api['adminMemberPage']>[0]) => turnPages((n) => admin.adminMemberPage(filter, n))
        expect(await page({})).toEqual(all)
        expect(uids(all)).not.toContain(world.uid.unverified)
        await expect(admin.adminMemberPage({ words: '없는 사람' }, 1)).resolves.toEqual({ rows: [], total: 0, page: 1, waiting: all.filter(isWaiting).length, all: all.length })
        expect(await page({ isWaiting: true })).toEqual(all.filter(isWaiting))
        for (const state of ['superAdmin', 'admin', 'approved', 'pending', 'rejected', 'suspended'] as const) {
          expect(await page({ state })).toEqual(all.filter((m) => m.role === state || m.approval === state))
        }
        const me = all.find((m) => m.uid === world.uid.residentB)!
        expect(uids(await page({ words: `  ${me.name}   101동 1204호 ` }))).toEqual([me.uid])
        expect(uids(await page({ words: me.email!.toUpperCase() }))).toEqual([me.uid])
      })
      it('동·호수는 동, 호, 방향 미확인으로 거르고 승인된 사람의 이름만 붙인다', async () => {
        const all = await admin.adminUnits()
        const page = async (filter: Parameters<Api['adminUnitPage']>[0]) => (await turnPages((n) => admin.adminUnitPage(filter, n))).map(({ people: _people, ...unit }) => unit)
        expect(await page({})).toEqual(all)
        expect(await page({ dong: 101, ho: '20' })).toEqual(all.filter((unit) => unit.dong === 101 && String(unit.ho).includes('20')))
        expect(await page({ isUncheckedOnly: true })).toEqual(all.filter((unit) => !unit.isOrientationChecked))
        expect(await admin.adminDongs()).toEqual([...new Set(all.map((unit) => unit.dong))])
        const peopleOf = async (dong: number, ho: number) => (await admin.adminUnitPage({ dong, ho: String(ho) }, 1)).rows[0].people
        expect(await peopleOf(101, 1203)).toHaveLength(2)
        await admin.adminSuspendMember(world.uid.spouseA, '사유')
        expect(await peopleOf(101, 1203)).toHaveLength(1)
        expect(await peopleOf(101, 1301)).toEqual([])
      })
      it('변경 기록은 한 일, 검색어, 회원으로 거르고 최근 것부터 나온다', async () => {
        for (let i = 0; i < 11; i += 1) {
          await admin.adminSuspendMember(world.uid.residentB, `사유-${i}`)
          await admin.adminRestoreMember(world.uid.residentB)
        }
        await admin.adminSuspendMember(world.uid.spouseA, '100% 확인')
        const all = await boss.adminLogs()
        const page = (filter: Parameters<Api['adminLogPage']>[0]) => turnPages((n) => boss.adminLogPage(filter, n))
        expect(await page({})).toEqual(all)
        expect(await page({ targetUid: world.uid.residentB })).toEqual(all.filter((log) => log.targetUid === world.uid.residentB))
        expect(await page({ action: '일시 정지', words: '사유-10' })).toHaveLength(1)
        // %와 _가 '아무 글자나'로 쓰이면 모든 기록이 나온다.
        expect((await page({ words: '%' })).map((log) => log.reason)).toEqual(['100% 확인'])
        expect(await page({ words: '사_유' })).toEqual([])
        expect((await boss.adminLogPage({ words: '없는 말' }, 1)).actions).toEqual(expect.arrayContaining(['일시 정지', '정지 해제']))
      })
      it('없는 쪽을 물으면 가장 가까운 쪽을 주고, 너무 긴 검색어는 거절한다', async () => {
        for (const [asked, page] of [[-1, 1], [0, 1], [999, 1]]) await expect(admin.adminMemberPage({ isWaiting: true }, asked)).resolves.toMatchObject({ page })
        const words = '가'.repeat(101)
        await expect(admin.adminMemberPage({ words }, 1)).rejects.toEqual(code('invalid'))
        await expect(admin.adminUnitPage({ ho: words }, 1)).rejects.toEqual(code('invalid'))
        await expect(boss.adminLogPage({ words }, 1)).rejects.toEqual(code('invalid'))
      })
    })

    describe('관리자', () => {
      it('자기 신청은 관리자도 최고 관리자도 스스로 승인하거나 반려하지 못한다', async () => {
        for (const [who, api, other] of [['admin', admin, boss], ['superAdmin', boss, admin]] as const) {
          await api.requestUnit(request)
          await expect(approve(api, world.uid[who])).rejects.toEqual(code('forbidden'))
          await expect(api.adminRejectMember(world.uid[who], '사유')).rejects.toEqual(code('forbidden'))
          expect((await api.adminMembers()).find((m) => m.uid === world.uid[who])).toMatchObject({ canDecide: false, unit: null })
          await approve(other, world.uid[who])
          await expect(api.me()).resolves.toMatchObject({ unit: { id: world.ids.unitA } })
        }
      })
      it('관리자는 자신과 다른 관리자, 최고 관리자를 정지하거나 이사 처리하지 못한다', async () => {
        await boss.adminSetRole(world.uid.residentB, 'admin', '동대표')
        const before = await boss.adminMembers()
        for (const who of ['admin', 'residentB', 'superAdmin'] as const) {
          await expect(admin.adminSuspendMember(world.uid[who], '사유')).rejects.toEqual(code('forbidden'))
          await expect(admin.adminMoveOutMember(world.uid[who], '사유')).rejects.toEqual(code('forbidden'))
        }
        expect(await boss.adminMembers()).toEqual(before)
      })
      it('정지된 관리자는 최고 관리자만 풀어 준다', async () => {
        await expect(admin.adminRestoreMember(world.uid.suspendedAdmin)).rejects.toEqual(code('forbidden'))
        await boss.adminRestoreMember(world.uid.suspendedAdmin)
        await expect(world.as('suspendedAdmin').adminMembers()).resolves.toBeTruthy()
      })
      it('최고 관리자는 여러 명일 수 있고, 한 명이 남을 때까지만 내려놓을 수 있다', async () => {
        await boss.adminSetRole(world.uid.residentB, 'superAdmin', '회장')
        await expect(b.adminLogs()).resolves.toBeTruthy()
        await b.adminSetRole(world.uid.superAdmin, 'admin', '교대')
        await expect(boss.adminLogs()).rejects.toEqual(code('forbidden'))
        await expect(boss.adminMembers()).resolves.toBeTruthy()
        for (const role of ['admin', 'resident'] as const) await expect(b.adminSetRole(world.uid.residentB, role, '사유')).rejects.toEqual(code('conflict'))
      })
      it('마지막 최고 관리자는 정지하거나 이사 처리할 수 없다', async () => {
        await expect(boss.adminSuspendMember(world.uid.superAdmin, '사유')).rejects.toEqual(code('conflict'))
        await expect(boss.adminMoveOutMember(world.uid.superAdmin, '사유')).rejects.toEqual(code('conflict'))
        await expect(boss.adminSetRole(world.uid.superAdmin, 'resident', '사유')).rejects.toEqual(code('conflict'))
      })
      it('관리자로 지정하면 바로 쓸 수 있고, 해제하면 바로 막히며, 둘 다 기록이 남는다', async () => {
        await boss.adminSetRole(world.uid.residentB, 'admin', '동대표')
        await expect(b.adminMembers()).resolves.toBeTruthy()
        await boss.adminSetRole(world.uid.residentB, 'resident', '임기 끝')
        await expect(b.adminMembers()).rejects.toEqual(code('forbidden'))
        const logs = (await boss.adminLogs()).slice(0, 2)
        expect(logs.map((log) => [log.action, log.targetUid])).toEqual([['역할 변경: 관리자 → 일반', world.uid.residentB], ['역할 변경: 일반 → 관리자', world.uid.residentB]])
      })
      it('승인되지 않은 회원은 관리자로 지정할 수 없고, 없는 역할은 받지 않는다', async () => {
        for (const who of ['pending', 'rejected', 'suspended', 'unverified'] as const) {
          await expect(boss.adminSetRole(world.uid[who], 'admin', '사유')).rejects.toEqual(code('conflict'))
        }
        await expect(boss.adminSetRole(world.uid.residentB, 'owner' as 'admin', '사유')).rejects.toEqual(code('invalid'))
        await expect(boss.adminSetRole(world.uid.residentB, 'toString' as 'admin', '사유')).rejects.toEqual(code('invalid'))
      })
      it('이사 처리한 관리자는 다시 승인받아도 입주민으로 돌아온다', async () => {
        await boss.adminSetRole(world.uid.residentB, 'admin', '동대표')
        await boss.adminMoveOutMember(world.uid.residentB, '이사')
        await b.requestUnit(request)
        await approve(admin, world.uid.residentB)
        await expect(b.me()).resolves.toMatchObject({ approval: 'approved', role: 'resident' })
        await expect(b.adminMembers()).rejects.toEqual(code('forbidden'))
      })
      it('라인 전체에 적용해도 다른 라인과 다른 동은 바뀌지 않는다', async () => {
        const before = await admin.adminUnits()
        const { dong, ho } = before.find((unit) => unit.id === world.ids.unitA)!
        await admin.adminSetUnitPlan(world.ids.unitA, '59B', true, true)
        const isLine = (unit: { dong: number; ho: number }) => unit.dong === dong && unit.ho % 100 === ho % 100
        for (const [i, unit] of (await admin.adminUnits()).entries()) {
          if (isLine(unit)) expect(unit).toMatchObject({ planType: '59B', mirrored: true, isOrientationChecked: true })
          else expect(unit).toEqual(before[i])
        }
      })
      it('권한을 거두려면 사유가 있어야 하고 기록이 남는다', async () => {
        const setAdmin = (uid: string, reason: string) => boss.adminSetRole(uid, 'admin', reason)
        for (const act of [admin.adminRejectMember, admin.adminSuspendMember, admin.adminMoveOutMember, setAdmin]) {
          await expect(act(world.uid.residentB, ' ')).rejects.toEqual(code('invalid'))
        }
        await admin.adminSuspendMember(world.uid.residentB, '확인 필요')
        expect((await boss.adminLogs())[0]).toMatchObject({ action: '일시 정지', reason: '확인 필요' })
      })
      it('검토하는 사이 신청한 호수가 바뀌면 승인되지 않는다', async () => {
        const { pending } = world.uid
        const seen = (await admin.adminMembers()).find((m) => m.uid === pending)!.unitRequest!
        await world.as('pending').requestUnit({ ...request, dong: 101, ho: 1204 })
        await expect(admin.adminApproveMember(pending, seen)).rejects.toEqual(code('conflict'))
        await expect(world.as('pending').me()).resolves.toMatchObject({ approval: 'pending', unit: null })
      })
    })

    describe('회원 상태가 바뀌면 바로 반영된다', () => {
      it('정지된 회원은 다시 신청하거나 반려를 거쳐 정지를 풀 수 없다', async () => {
        await b.requestUnit(request)
        await admin.adminSuspendMember(world.uid.residentB, '사유')
        await expect(b.requestUnit(request)).rejects.toEqual(code('forbidden'))
        await expect(admin.adminRejectMember(world.uid.residentB, '사유')).rejects.toEqual(code('conflict'))
        await expect(approve(admin, world.uid.residentB)).rejects.toEqual(code('conflict'))
      })
      it('신청 내용에 역할과 승인을 끼워 넣어도 권한이 생기지 않는다', async () => {
        const pending = world.as('pending')
        await pending.requestUnit({ ...request, role: 'admin', approval: 'approved', unitId: world.ids.unitA } as UnitRequest)
        await expect(pending.me()).resolves.toMatchObject({ role: 'resident', approval: 'pending', unit: null })
        await expect(pending.household()).rejects.toEqual(code('forbidden'))
      })
      it('이메일을 확인하지 않은 계정은 승인할 수 없다', async () => {
        await expect(approve(admin, world.uid.unverified)).rejects.toEqual(code('conflict'))
      })
      it('가입 신청으로 이미 있는 호수의 평면 타입을 바꾸지 못한다', async () => {
        const typeOf = async () => (await admin.adminUnits()).find((unit) => unit.id === world.ids.unitA)
        const before = await typeOf()
        await world.as('pending').requestUnit({ ...request, planType: '59A', mirrored: true })
        await approve(admin, world.uid.pending)
        expect(await typeOf()).toEqual(before)
      })
    })

    describe('동·호수 확인', () => {
      it('평면 타입만 알려주고 누가 사는지는 알리지 않는다', async () => {
        await expect(world.as('signedOut').lookupUnit({ dong: 101, ho: 1203 })).resolves.toEqual({ planType: '74A' })
      })
      it('단지에 없는 호수는 조회도 신청도 되지 않는다', async () => {
        const pending = world.as('pending')
        await expect(world.as('signedOut').lookupUnit({ dong: 999, ho: 101 })).rejects.toEqual(code('not_found'))
        await expect(pending.requestUnit({ ...request, dong: 999 })).rejects.toEqual(code('invalid'))
      })
      it('다른 타입으로 신청하면 관리자에게 표의 값을 함께 보여주고, 승인해도 표의 값을 쓴다', async () => {
        await world.as('pending').requestUnit({ ...request, planType: '59A', mirrored: true })
        const row = (await admin.adminMembers()).find((m) => m.uid === world.uid.pending)
        expect(row).toMatchObject({ unitRequest: { planType: '59A', mirrored: true }, requestedUnit: { planType: '74A', mirrored: false } })
        await approve(admin, world.uid.pending)
        expect((await world.as('pending').me()).unit).toMatchObject({ planType: '74A', mirrored: false })
      })
      it('추정이던 방향만 승인할 때 신청한 값으로 정해진다', async () => {
        await world.as('pending').requestUnit({ ...request, ...world.ids.guessedUnit, mirrored: false })
        await approve(admin, world.uid.pending)
        expect((await world.as('pending').me()).unit).toMatchObject({ mirrored: false, isOrientationChecked: true })
      })
    })

    describe('우리 집 도면 방향', () => {
      const guess = async (uid: string) => {
        await world.as('pending').requestUnit({ ...request, ...world.ids.guessedUnit, mirrored: null })
        await approve(admin, uid)
      }
      it('승인된 뒤 추정이던 방향을 직접 정하면 확인된 방향이 되고 기록이 남는다', async () => {
        const pending = world.as('pending')
        await guess(world.uid.pending)
        expect((await pending.me()).unit).toMatchObject({ mirrored: true, isOrientationChecked: false })
        // 추정과 같은 방향을 골라도 확인된 것으로 바뀐다.
        await pending.setDirection(true)
        expect((await pending.me()).unit).toMatchObject({ mirrored: true, isOrientationChecked: true })
        expect((await boss.adminLogs())[0]).toMatchObject({ action: '도면 방향 선택', target: '101동 1301호 좌우 반전' })
      })
      it('가족에게 함께 적용되고, 다른 호수와 평면 타입은 바뀌지 않는다', async () => {
        const before = await admin.adminUnits()
        await a.setDirection(true)
        expect((await world.as('spouseA').me()).unit).toMatchObject({ mirrored: true })
        expect(await admin.adminUnits()).toEqual(before.map((unit) => (unit.id === world.ids.unitA ? { ...unit, mirrored: true } : unit)))
        await world.as('spouseA').setDirection(false)
        expect(await admin.adminUnits()).toEqual(before)
      })
      it('이미 정한 방향을 다시 고르면 기록을 더 남기지 않는다', async () => {
        const before = await boss.adminLogs()
        await a.setDirection(false)
        expect(await boss.adminLogs()).toEqual(before)
      })
      it('연결된 호수가 없으면 관리자도 정할 수 없고, 방향이 아닌 값은 거절한다', async () => {
        for (const api of [admin, boss]) await expect(api.setDirection(true)).rejects.toEqual(code('forbidden'))
        for (const bad of [null, 'nope']) await expect(a.setDirection(bad as unknown as boolean)).rejects.toEqual(code('invalid'))
      })
    })

    it('받은 객체를 고쳐도 저장된 자료는 바뀌지 않는다', async () => {
      const me = await a.me()
      me.role = 'admin'
      await expect(a.me()).resolves.toMatchObject({ role: 'resident' })
    })
  })
}
