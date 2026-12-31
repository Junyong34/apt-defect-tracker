import { beforeEach, describe, expect, it } from 'vitest'
import type { Level } from '../domain/policy'
import type { DefectInput, UnitRequest } from '../domain/types'
import { MAX_WAITING_PHOTOS } from '../domain/validate'
import type { Api } from './types'

/** 시험에 쓰는 사람. A와 A의 배우자는 같은 호수, B는 타입이 같은 다른 호수, otherType은 평면 타입이 다르다. */
export type Who = 'signedOut' | 'unverified' | 'pending' | 'rejected' | 'suspended' | 'suspendedAdmin' | 'residentA' | 'spouseA' | 'residentB' | 'otherType' | 'admin' | 'superAdmin'

export type World = {
  as: (who: Who) => Api
  uid: Record<Who, string>
  /** 준비된 자료의 id. common 글은 모두 A가 썼다. */
  ids: { defectA: string; defectB: string; photoA: string; photoB: string; commonApproved: string; commonPending: string; commonRejected: string; pendingPhoto: string; unitA: string; typeByB: string; typePhoto: string; typePending: string; /** 방향이 추정(좌우 반전)인 호수 */ guessedUnit: { dong: number; ho: number } }
}

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
/** 크기 정보만 든 JPEG */
const planJpeg = (width: number, height: number) => {
  const bytes = [0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]
  return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
}
const input = (extra: object = {}): DefectInput => ({
  space: '거실',
  placeDetail: '',
  part: '벽',
  symptom: '긁힘',
  trade: '',
  note: '시험',
  foundOn: '2026-01-01',
  pin: null,
  photos: [],
  ...extra,
})
const commonInput = (extra: object = {}) => input({ space: '주차장', ...extra })
const request: UnitRequest = { dong: 101, ho: 1203, planType: '74A', mirrored: false }
const code = (value: string) => expect.objectContaining({ code: value })

type Rule = { needs: Level; /** 부르기 전에 갖춰야 할 상태 */ prepare?: (world: World) => Promise<unknown>; call: (api: Api, world: World) => Promise<unknown> }

/** 기능마다 필요한 권한. 구현을 보지 않고 따로 적는다. 기능을 추가하고 여기에 안 적으면 타입 검사가 실패한다. */
const rules: { [K in keyof Api]: Rule } = {
  me: { needs: 'member', call: (api) => api.me() },
  lookupUnit: { needs: 'public', call: (api) => api.lookupUnit({ dong: 101, ho: 1203 }) },
  requestUnit: { needs: 'member', call: (api) => api.requestUnit(request) },
  floorplan: { needs: 'member', call: (api) => api.floorplan('74A') },
  household: { needs: 'resident', call: (api) => api.household() },
  listDefects: { needs: 'resident', call: (api) => api.listDefects() },
  createDefect: { needs: 'resident', call: (api) => api.createDefect(input()) },
  listCommon: { needs: 'resident', call: (api) => api.listCommon() },
  listMyPosts: { needs: 'resident', call: (api) => api.listMyPosts() },
  listType: { needs: 'resident', call: (api) => api.listType() },
  createType: { needs: 'resident', call: (api) => api.createType(input()) },
  markSame: { needs: 'resident', call: (api, { ids }) => api.markSame(ids.typeByB, true) },
  createCommon: { needs: 'resident', call: (api) => api.createCommon(commonInput()) },
  getDefect: { needs: 'resident', call: (api, { ids }) => api.getDefect(ids.commonApproved) },
  updateDefect: { needs: 'resident', call: (api, { ids }) => api.updateDefect(ids.defectA, input()) },
  deleteDefect: { needs: 'resident', call: (api, { ids }) => api.deleteDefect(ids.defectA) },
  listDeleted: { needs: 'resident', call: (api) => api.listDeleted() },
  restoreDefect: {
    needs: 'resident',
    prepare: (world) => world.as('residentA').deleteDefect(world.ids.defectA),
    call: (api, { ids }) => api.restoreDefect(ids.defectA),
  },
  setDefectStatus: { needs: 'resident', call: (api, { ids }) => api.setDefectStatus(ids.defectA, 'done') },
  uploadPhoto: { needs: 'resident', call: (api) => api.uploadPhoto(jpeg()) },
  listWaitingPhotos: { needs: 'resident', call: (api) => api.listWaitingPhotos() },
  dropWaitingPhotos: { needs: 'resident', call: (api) => api.dropWaitingPhotos([]) },
  photoUrl: { needs: 'resident', call: (api, { ids }) => api.photoUrl(ids.photoA) },
  adminSummary: { needs: 'admin', call: (api) => api.adminSummary() },
  adminMembers: { needs: 'admin', call: (api) => api.adminMembers() },
  adminApproveMember: { needs: 'admin', call: (api, { uid }) => api.adminApproveMember(uid.pending) },
  adminRejectMember: { needs: 'admin', call: (api, { uid }) => api.adminRejectMember(uid.pending, '사유') },
  adminSuspendMember: { needs: 'admin', call: (api, { uid }) => api.adminSuspendMember(uid.residentB, '사유') },
  adminRestoreMember: { needs: 'admin', call: (api, { uid }) => api.adminRestoreMember(uid.suspended) },
  adminMoveOutMember: { needs: 'admin', call: (api, { uid }) => api.adminMoveOutMember(uid.residentB, '사유') },
  adminSetRole: { needs: 'superAdmin', call: (api, { uid }) => api.adminSetRole(uid.residentB, 'admin', '사유') },
  adminStats: { needs: 'superAdmin', call: (api) => api.adminStats() },
  adminDefects: { needs: 'superAdmin', call: (api) => api.adminDefects() },
  adminCommon: { needs: 'admin', call: (api) => api.adminCommon() },
  adminReviewCommon: { needs: 'admin', call: (api, { ids }) => api.adminReviewCommon(ids.commonPending, 1, true, '') },
  adminUnits: { needs: 'admin', call: (api) => api.adminUnits() },
  adminSetUnitPlan: { needs: 'admin', call: (api, { ids }) => api.adminSetUnitPlan(ids.unitA, '74A', true, true) },
  adminFloorplans: { needs: 'superAdmin', call: (api) => api.adminFloorplans() },
  adminSetFloorplan: { needs: 'superAdmin', call: async (api, world) => {
    const { width, height } = (await world.as('superAdmin').floorplan('74A'))!
    await api.adminSetFloorplan('74A', planJpeg(width, height), planJpeg(width, height))
  } },
  adminLogs: { needs: 'superAdmin', call: (api) => api.adminLogs() },
}
const methods = Object.keys(rules) as (keyof Api)[]
const below = (level: Level): Who[] => {
  const noMember: Who[] = ['signedOut', 'unverified']
  const noResident: Who[] = [...noMember, 'pending', 'rejected', 'suspended', 'suspendedAdmin']
  return { public: [], member: noMember, resident: noResident, admin: [...noResident, 'residentA' as const], superAdmin: [...noResident, 'residentA' as const, 'admin' as const] }[level]
}

/**
 * 데이터를 내주는 쪽이 반드시 지켜야 할 약속. 지금은 브라우저 안의 가짜 서버로 돌린다.
 * Worker를 만들면 같은 시험을 실제 API에도 돌려야 한다. 그 전까지는 실제 보안을 확인한 것이 아니다.
 */
export function describeApiContract(name: string, createWorld: () => World | Promise<World>) {
  describe(`${name}: 권한 약속`, () => {
    let world: World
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

    describe('권한이 모자라면 기능마다 거절하고 아무것도 바꾸지 않는다', () => {
      const cases = methods.flatMap((method) => below(rules[method].needs).map((who) => [method, who] as const))
      it.each(cases)('%s ← %s', async (method, who) => {
        const snapshot = () => Promise.all([admin.adminMembers(), boss.adminDefects(), admin.adminCommon(), admin.adminUnits(), boss.adminLogs(), boss.adminFloorplans()])
        await rules[method].prepare?.(world)
        const before = await snapshot()
        await expect(rules[method].call(world.as(who), world)).rejects.toEqual(code(who === 'signedOut' ? 'unauthenticated' : 'forbidden'))
        expect(await snapshot()).toEqual(before)
      })
    })

    // 거절 시험이 '모두 거절'로 통과하는 일을 막는다.
    it.each(methods)('%s: 권한이 있으면 된다', async (method) => {
      const who: Who = { public: 'signedOut', member: 'pending', resident: 'residentA', admin: 'admin', superAdmin: 'superAdmin' }[rules[method].needs] as Who
      await rules[method].prepare?.(world)
      await expect(rules[method].call(world.as(who), world)).resolves.not.toThrow()
    })

    describe('다른 호수', () => {
      it('목록에 섞이지 않는다', async () => {
        const [mine, spouse, others] = await Promise.all([a.listDefects(), world.as('spouseA').listDefects(), b.listDefects()])
        expect(mine.length).toBeGreaterThan(0)
        expect(spouse.map((d) => d.id)).toEqual(mine.map((d) => d.id))
        expect(mine.map((d) => d.id)).not.toContain(world.ids.defectB)
        expect(others.map((d) => d.id)).not.toContain(world.ids.defectA)
      })

      it.each<[string, (api: Api, id: string) => Promise<unknown>]>([
        ['읽기', (api, id) => api.getDefect(id)],
        ['고치기', (api, id) => api.updateDefect(id, input())],
        ['상태 바꾸기', (api, id) => api.setDefectStatus(id, 'done')],
        ['지우기', (api, id) => api.deleteDefect(id)],
        ['되살리기', (api, id) => api.restoreDefect(id)],
      ])('%s: 없는 글과 똑같이 응답한다', async (_name, call) => {
        const failure = (id: string) => call(b, id).then(() => 'ok', (error: { code: string; message: string }) => [error.code, error.message])
        const denied = await failure(world.ids.defectA)
        expect(denied).toEqual(await failure('no-such-id'))
        expect(denied).toContain('not_found')
      })

      it('사진 주소를 알아도 받지 못한다', async () => {
        await expect(b.photoUrl(world.ids.photoA)).rejects.toEqual(code('not_found'))
        await expect(world.as('spouseA').photoUrl(world.ids.photoA)).resolves.toBeTruthy()
      })

      it('호수, 작성자, 상태, 번호를 끼워 넣어도 서버가 정한 값을 쓴다', async () => {
        const forged = { unitId: world.ids.unitA, authorUid: world.uid.residentA, status: 'done', no: 777, version: 9, createdOn: '2000-01-01', id: 'forged' }
        const id = await b.createDefect(input(forged))
        expect(id).not.toBe('forged')
        const created = await b.getDefect(id)
        expect(created).toMatchObject({ status: 'open', version: 1, isMine: true })
        expect(created.no).not.toBe(777)
        expect(created.createdOn).not.toBe('2000-01-01')
        expect(created.unit?.id).not.toBe(world.ids.unitA)
        await expect(a.getDefect(id)).rejects.toEqual(code('not_found'))
      })

      it('고칠 때 끼워 넣어도 글의 주인과 상태는 그대로다', async () => {
        const before = await a.getDefect(world.ids.defectA)
        await a.updateDefect(world.ids.defectA, input({ unitId: 'x', authorUid: 'x', status: 'done', no: 5000, scope: 'common', review: 'approved' }))
        const { unit, status, no, scope, review } = await a.getDefect(world.ids.defectA)
        expect({ unit, status, no, scope, review }).toEqual({ unit: before.unit, status: before.status, no: before.no, scope: 'unit', review: null })
      })
    })

    describe('사진', () => {
      it('남이 올린 사진을 내 글에 붙여 훔쳐볼 수 없다', async () => {
        const loose = await a.uploadPhoto(jpeg())
        for (const id of [world.ids.photoA, loose, 'no-such-photo']) {
          await expect(b.createDefect(input({ photos: [{ id, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
          await expect(b.setDefectStatus(world.ids.defectB, 'done', id)).rejects.toEqual(code('invalid'))
          await expect(b.photoUrl(id)).rejects.toEqual(code('not_found'))
        }
      })
      it('글에 붙기 전 사진은 가족과 관리자도 보지 못한다', async () => {
        const loose = await a.uploadPhoto(jpeg())
        await expect(a.photoUrl(loose)).resolves.toBeTruthy()
        for (const who of ['spouseA', 'admin', 'superAdmin'] as const) await expect(world.as(who).photoUrl(loose)).rejects.toEqual(code('not_found'))
      })
      it('미리 올린 사진은 올린 사람에게만 보인다', async () => {
        const id = await a.uploadPhoto(jpeg(), true)
        expect(await a.listWaitingPhotos()).toContain(id)
        for (const who of ['spouseA', 'residentB', 'admin', 'superAdmin'] as const) {
          expect(await world.as(who).listWaitingPhotos()).not.toContain(id)
          await expect(world.as(who).photoUrl(id)).rejects.toEqual(code('not_found'))
          await world.as(who).dropWaitingPhotos([id])
        }
        await expect(b.createDefect(input({ photos: [{ id, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
        expect(await a.listWaitingPhotos()).toContain(id)
      })
      it('미리 올린 사진을 하자에 쓰면 목록에서 빠지고 다른 하자에 또 쓰지 못한다', async () => {
        const [id, rest] = [await a.uploadPhoto(jpeg(), true), await a.uploadPhoto(jpeg(), true)]
        const photos = [{ id, kind: 'far', mark: null }]
        const defectId = await a.createDefect(input({ photos }))
        const waiting = await a.listWaitingPhotos()
        expect(waiting).not.toContain(id)
        expect(waiting).toContain(rest)
        await expect(a.createDefect(input({ photos }))).rejects.toEqual(code('invalid'))
        await a.updateDefect(defectId, input())
        await a.deleteDefect(defectId)
        expect(await a.listWaitingPhotos()).not.toContain(id)
      })
      it('등록에 실패하면 사진이 목록에 남는다', async () => {
        const id = await a.uploadPhoto(jpeg(), true)
        await expect(a.createDefect(input({ space: '없는 방', photos: [{ id, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
        expect(await a.listWaitingPhotos()).toContain(id)
      })
      it('목록에서 뺀 사진과 바로 붙이려고 올린 사진은 목록에 나오지 않는다', async () => {
        const [id, direct] = [await a.uploadPhoto(jpeg(), true), await a.uploadPhoto(jpeg())]
        await a.dropWaitingPhotos([id])
        const waiting = await a.listWaitingPhotos()
        expect(waiting).not.toContain(id)
        expect(waiting).not.toContain(direct)
      })
      it('미리 올려 두는 사진 수를 제한한다', async () => {
        const count = MAX_WAITING_PHOTOS - (await a.listWaitingPhotos()).length
        for (let i = 0; i < count; i += 1) await a.uploadPhoto(jpeg(), true)
        await expect(a.uploadPhoto(jpeg(), true)).rejects.toEqual(code('conflict'))
        await expect(a.uploadPhoto(jpeg())).resolves.toBeTruthy()
      })
      it('내 사진이라도 다른 글에 붙은 것은 옮길 수 없다', async () => {
        await expect(a.createCommon(commonInput({ photos: [{ id: world.ids.photoA, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
      })
      it('같은 사진을 완료 사진으로 다시 붙일 수 없다', async () => {
        await expect(a.setDefectStatus(world.ids.defectA, 'done', world.ids.photoA)).rejects.toEqual(code('invalid'))
      })
      it('승인 전 공용부 사진은 다른 입주민에게 보이지 않는다', async () => {
        await expect(b.photoUrl(world.ids.pendingPhoto)).rejects.toEqual(code('not_found'))
        await expect(admin.photoUrl(world.ids.pendingPhoto)).resolves.toBeTruthy()
      })
      it('JPEG이 아닌 파일은 받지 않는다', async () => {
        await expect(a.uploadPhoto(new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' }))).rejects.toEqual(code('invalid'))
      })
    })

    describe('공용부 글', () => {
      it('승인 전과 반려된 글은 작성자와 관리자만 본다', async () => {
        for (const id of [world.ids.commonPending, world.ids.commonRejected]) {
          await expect(b.getDefect(id)).rejects.toEqual(code('not_found'))
          expect((await b.listCommon()).map((d) => d.id)).not.toContain(id)
          await expect(a.getDefect(id)).resolves.toMatchObject({ id })
          await expect(admin.getDefect(id)).resolves.toMatchObject({ id })
        }
      })
      it('스스로 승인된 글로 만들 수 없다', async () => {
        const id = await a.createCommon(commonInput({ review: 'approved' }))
        await expect(a.getDefect(id)).resolves.toMatchObject({ review: 'pending' })
        await expect(b.getDefect(id)).rejects.toEqual(code('not_found'))
      })
      it('승인된 글을 고치면 다시 승인받기 전까지 숨긴다', async () => {
        await a.updateDefect(world.ids.commonApproved, commonInput({ note: '바꿔치기' }))
        await expect(b.getDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
      })
      it('관리자가 읽은 뒤 바뀐 글은 승인되지 않는다', async () => {
        const { version } = await admin.getDefect(world.ids.commonPending)
        await a.updateDefect(world.ids.commonPending, commonInput({ note: '바꿔치기' }))
        await expect(admin.adminReviewCommon(world.ids.commonPending, version, true, '')).rejects.toEqual(code('conflict'))
        await expect(b.getDefect(world.ids.commonPending)).rejects.toEqual(code('not_found'))
      })
      it('작성자도 처리 상태는 바꾸지 못하고, 남은 글을 고치지 못한다', async () => {
        await expect(a.setDefectStatus(world.ids.commonApproved, 'done')).rejects.toEqual(code('not_found'))
        await expect(b.updateDefect(world.ids.commonApproved, commonInput())).rejects.toEqual(code('not_found'))
      })
      it('다른 입주민에게 작성자와 호수를 알리지 않는다', async () => {
        const { email, name } = await a.me()
        const seen = JSON.stringify([await b.getDefect(world.ids.commonApproved), await b.listCommon()])
        for (const secret of [world.uid.residentA, email, name]) expect(seen).not.toContain(secret)
        expect((await b.listCommon()).every((d) => d.unit === null)).toBe(true)
      })
    })

    describe('타입 글', () => {
      it('다른 타입 입주민은 글, 목록, 사진 모두 보지 못한다', async () => {
        const other = world.as('otherType')
        await expect(a.photoUrl(world.ids.typePhoto)).resolves.toBeTruthy()
        expect((await a.listType()).map((d) => d.id)).toContain(world.ids.typeByB)
        await expect(other.getDefect(world.ids.typeByB)).rejects.toEqual(code('not_found'))
        await expect(other.photoUrl(world.ids.typePhoto)).rejects.toEqual(code('not_found'))
        await expect(other.markSame(world.ids.typeByB, true)).rejects.toEqual(code('not_found'))
        expect((await other.listType()).map((d) => d.id)).not.toContain(world.ids.typeByB)
      })
      it('타입을 끼워 넣거나 새 타입을 신청해도 우리 집 타입으로만 보고 쓴다', async () => {
        const other = world.as('otherType')
        await other.requestUnit(request)
        await expect(other.getDefect(world.ids.typeByB)).rejects.toEqual(code('not_found'))
        const id = await a.createType(input({ planType: '59A', sameUnitIds: ['x', 'y'], review: 'approved' }))
        await expect(a.getDefect(id)).resolves.toMatchObject({ planType: '74A', households: 1, review: 'pending' })
      })
      it('승인 전에는 같은 타입 이웃과 가족도 보지 못한다', async () => {
        for (const who of ['residentA', 'residentB', 'spouseA'] as const) {
          await expect(world.as(who).getDefect(world.ids.typePending)).rejects.toEqual(code('not_found'))
          await expect(world.as(who).markSame(world.ids.typePending, true)).rejects.toEqual(code('not_found'))
        }
      })
      it('글쓴이와 동의한 집의 호수를 알리지 않는다', async () => {
        await a.markSame(world.ids.typeByB, true)
        const { unit: unitB, name, email } = await b.me()
        const seen = JSON.stringify([await a.getDefect(world.ids.typeByB), await a.listType(), await b.getDefect(world.ids.typeByB)])
        for (const secret of [unitB!.id, world.ids.unitA, name, email, world.uid.residentB, 'sameUnitIds']) expect(seen).not.toContain(`"${secret}"`)
      })
      it('한 집은 몇 명이 몇 번 눌러도 한 세대로 센다', async () => {
        const count = async () => (await b.getDefect(world.ids.typeByB)).households
        const before = await count()
        await a.markSame(world.ids.typeByB, true)
        await a.markSame(world.ids.typeByB, true)
        await world.as('spouseA').markSame(world.ids.typeByB, true)
        expect(await count()).toBe(before + 1)
        await a.markSame(world.ids.typeByB, false)
        expect(await count()).toBe(before)
      })
      it('글쓴이 집은 자기 글에 세대 수를 더하지 못한다', async () => {
        await expect(b.markSame(world.ids.typeByB, true)).rejects.toEqual(code('not_found'))
      })
      it('세대 글이나 시설 글에는 표시할 수 없다', async () => {
        await expect(a.markSame(world.ids.defectA, true)).rejects.toEqual(code('not_found'))
        await expect(b.markSame(world.ids.commonApproved, true)).rejects.toEqual(code('not_found'))
      })
      it('고치면 다시 승인받고, 고치기 전에 받은 동의는 지운다', async () => {
        await b.updateDefect(world.ids.typeByB, input({ note: '바꿔치기' }))
        await expect(b.getDefect(world.ids.typeByB)).resolves.toMatchObject({ review: 'pending', households: 1 })
        await expect(a.getDefect(world.ids.typeByB)).rejects.toEqual(code('not_found'))
      })
    })

    describe('삭제와 복구', () => {
      it('지우면 가족, 관리자, 목록, 사진, 집계에서 모두 사라지고 되살리면 그대로 돌아온다', async () => {
        const { defectA, photoA } = world.ids
        const before = await a.getDefect(defectA)
        const counts = await boss.adminStats()
        await world.as('spouseA').deleteDefect(defectA)
        for (const who of ['residentA', 'spouseA', 'superAdmin'] as const) {
          await expect(world.as(who).getDefect(defectA)).rejects.toEqual(code('not_found'))
          await expect(world.as(who).photoUrl(photoA)).rejects.toEqual(code('not_found'))
        }
        expect([...(await a.listDefects()), ...(await boss.adminDefects())].map((d) => d.id)).not.toContain(defectA)
        expect((await boss.adminStats()).unit).not.toEqual(counts.unit)
        expect((await a.listDeleted()).map((d) => d.id)).toEqual([defectA])
        await a.restoreDefect(defectA)
        expect(await a.getDefect(defectA)).toEqual(before)
        await expect(a.photoUrl(photoA)).resolves.toBeTruthy()
        expect((await boss.adminStats()).unit).toEqual(counts.unit)
        expect((await boss.adminLogs()).slice(0, 2).map((log) => log.action)).toEqual(['글 되살리기', '글 삭제'])
      })
      it('관리자는 세대 글과 공용부 글을 지우지 못한다', async () => {
        for (const id of [world.ids.defectA, world.ids.commonApproved, world.ids.commonPending, world.ids.typeByB]) {
          for (const who of [admin, boss]) await expect(who.deleteDefect(id)).rejects.toEqual(code('not_found'))
          await expect(a.getDefect(id)).resolves.toBeTruthy()
        }
      })
      it('관리자와 다른 호수는 지운 글을 보거나 되살리지 못한다', async () => {
        await a.deleteDefect(world.ids.defectA)
        await a.deleteDefect(world.ids.commonPending)
        for (const other of [admin, boss, b, world.as('otherType')]) {
          expect(await other.listDeleted()).toEqual([])
          for (const id of [world.ids.defectA, world.ids.commonPending]) await expect(other.restoreDefect(id)).rejects.toEqual(code('not_found'))
        }
      })
      it('지운 글은 고치거나 승인할 수 없고, 사진을 다른 글에 옮길 수 없다', async () => {
        await a.deleteDefect(world.ids.defectA)
        await a.deleteDefect(world.ids.commonPending)
        await expect(a.updateDefect(world.ids.defectA, input())).rejects.toEqual(code('not_found'))
        await expect(a.setDefectStatus(world.ids.defectA, 'done')).rejects.toEqual(code('not_found'))
        await expect(admin.adminReviewCommon(world.ids.commonPending, 1, true, '')).rejects.toEqual(code('not_found'))
        await expect(a.createDefect(input({ photos: [{ id: world.ids.photoA, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
      })
      it('공개된 공용부 글은 글쓴이도 지우지 못하고, 되살린 글은 승인 상태가 바뀌지 않는다', async () => {
        await expect(a.deleteDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
        await a.deleteDefect(world.ids.commonPending)
        await a.restoreDefect(world.ids.commonPending)
        await expect(a.getDefect(world.ids.commonPending)).resolves.toMatchObject({ review: 'pending' })
        await expect(b.getDefect(world.ids.commonPending)).rejects.toEqual(code('not_found'))
      })
      it('글에서 뺀 사진은 보이지 않지만 남아 있어 같은 글에 다시 넣을 수 있다', async () => {
        const { defectA, photoA } = world.ids
        const { photos } = await a.getDefect(defectA)
        await a.updateDefect(defectA, input())
        for (const who of ['residentA', 'superAdmin'] as const) await expect(world.as(who).photoUrl(photoA)).rejects.toEqual(code('not_found'))
        await a.updateDefect(defectA, input({ photos }))
        await expect(a.photoUrl(photoA)).resolves.toBeTruthy()
      })
      it('지운 글의 번호를 새 글에 다시 쓰지 않는다', async () => {
        const id = await a.createDefect(input())
        const { no } = await a.getDefect(id)
        await a.deleteDefect(id)
        expect((await a.getDefect(await a.createDefect(input()))).no).toBe(no + 1)
      })
      it('이사 나간 사람은 지운 글을 되살리지 못한다', async () => {
        await b.deleteDefect(world.ids.defectB)
        await admin.adminMoveOutMember(world.uid.residentB, '이사')
        await expect(b.restoreDefect(world.ids.defectB)).rejects.toEqual(code('forbidden'))
      })
    })

    describe('관리자', () => {
      it('최고 관리자도 세대 글은 읽기만 한다', async () => {
        await expect(boss.getDefect(world.ids.defectA)).resolves.toMatchObject({ canEdit: false, canSetStatus: false, canDelete: false })
        await expect(boss.photoUrl(world.ids.photoA)).resolves.toBeTruthy()
        await expect(boss.updateDefect(world.ids.defectA, input())).rejects.toEqual(code('not_found'))
        await expect(boss.setDefectStatus(world.ids.defectA, 'done')).rejects.toEqual(code('not_found'))
      })
      it('관리자는 다른 집의 글과 사진을 주소를 알아도 보지 못한다', async () => {
        for (const id of [world.ids.defectA, world.ids.defectB, 'no-such-id']) await expect(admin.getDefect(id)).rejects.toEqual(code('not_found'))
        for (const id of [world.ids.photoA, world.ids.photoB]) await expect(admin.photoUrl(id)).rejects.toEqual(code('not_found'))
        expect(await admin.listDefects()).toEqual([])
      })
      it('관리자가 된 입주민은 자기 집 글만 계속 본다', async () => {
        await boss.adminSetRole(world.uid.residentB, 'admin', '동대표')
        await expect(b.getDefect(world.ids.defectB)).resolves.toMatchObject({ canEdit: true })
        await expect(b.getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
      })
      it('통계는 세대마다 지우지 않은 글을 센다', async () => {
        const unitA = async () => (await boss.adminStats()).units.find(({ unit }) => unit.id === world.ids.unitA)!.counts
        const before = await unitA()
        await a.createDefect(input())
        expect(await unitA()).toEqual({ ...before, open: before.open + 1 })
        const stats = await boss.adminStats()
        for (const status of ['open', 'doing', 'done'] as const) expect(stats.units.reduce((sum, row) => sum + row.counts[status], 0)).toBe(stats.unit[status])
      })
      it('자기 신청은 관리자도 최고 관리자도 스스로 승인하거나 반려하지 못한다', async () => {
        for (const [who, api, other] of [['admin', admin, boss], ['superAdmin', boss, admin]] as const) {
          await api.requestUnit(request)
          await expect(api.adminApproveMember(world.uid[who])).rejects.toEqual(code('forbidden'))
          await expect(api.adminRejectMember(world.uid[who], '사유')).rejects.toEqual(code('forbidden'))
          expect((await api.adminMembers()).find((m) => m.uid === world.uid[who])).toMatchObject({ canDecide: false, unit: null })
          await other.adminApproveMember(world.uid[who])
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
        await expect(b.adminStats()).resolves.toBeTruthy()
        await b.adminSetRole(world.uid.superAdmin, 'admin', '교대')
        await expect(boss.adminStats()).rejects.toEqual(code('forbidden'))
        await expect(boss.adminMembers()).resolves.toBeTruthy()
        for (const role of ['admin', 'resident'] as const) await expect(b.adminSetRole(world.uid.residentB, role, '사유')).rejects.toEqual(code('conflict'))
      })
      it('세대 글을 공용부 승인으로 공개할 수 없다', async () => {
        await expect(admin.adminReviewCommon(world.ids.defectA, 1, true, '')).rejects.toEqual(code('not_found'))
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
        await admin.adminApproveMember(world.uid.residentB)
        await expect(b.me()).resolves.toMatchObject({ approval: 'approved', role: 'resident' })
        await expect(b.adminMembers()).rejects.toEqual(code('forbidden'))
      })
      it('공개를 취소한 글은 바로 다른 입주민에게 보이지 않는다', async () => {
        await expect(b.getDefect(world.ids.commonApproved)).resolves.toBeTruthy()
        const { version } = await admin.getDefect(world.ids.commonApproved)
        await admin.adminReviewCommon(world.ids.commonApproved, version, false, '얼굴이 보임')
        await expect(b.getDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
        expect((await b.listCommon()).map((d) => d.id)).not.toContain(world.ids.commonApproved)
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
      it('하자 위치가 어긋날 도면이나 JPEG이 아닌 파일로는 바꾸지 못한다', async () => {
        const { width, height } = (await a.floorplan('74A'))!
        const good = planJpeg(width, height)
        const svg = new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' })
        const bad: [Blob, Blob][] = [[good, planJpeg(width, height + 9)], [planJpeg(width, height * 2), planJpeg(width, height * 2)], [svg, good], [good, svg], [jpeg(), jpeg()]]
        const before = await boss.adminFloorplans()
        for (const [image, mirrored] of bad) await expect(boss.adminSetFloorplan('74A', image, mirrored)).rejects.toEqual(code('invalid'))
        expect(await boss.adminFloorplans()).toEqual(before)
        await boss.adminSetFloorplan('74A', good, good)
        const after = await a.floorplan('74A')
        expect(after?.rooms).toEqual(before.find((row) => row.type === '74A')?.plan?.rooms)
      })
      it('권한을 거두려면 사유가 있어야 하고 기록이 남는다', async () => {
        const setAdmin = (uid: string, reason: string) => boss.adminSetRole(uid, 'admin', reason)
        for (const act of [admin.adminRejectMember, admin.adminSuspendMember, admin.adminMoveOutMember, setAdmin]) {
          await expect(act(world.uid.residentB, ' ')).rejects.toEqual(code('invalid'))
        }
        await admin.adminSuspendMember(world.uid.residentB, '확인 필요')
        expect((await boss.adminLogs())[0]).toMatchObject({ action: '일시 정지', reason: '확인 필요' })
      })
    })

    describe('회원 상태가 바뀌면 바로 반영된다', () => {
      it.each(['adminSuspendMember', 'adminMoveOutMember'] as const)('%s 뒤에는 이미 열어 둔 화면의 요청도 막힌다', async (action) => {
        await expect(b.getDefect(world.ids.defectB)).resolves.toBeTruthy()
        await admin[action](world.uid.residentB, '사유')
        await expect(b.getDefect(world.ids.defectB)).rejects.toEqual(code('forbidden'))
        await expect(b.photoUrl(world.ids.photoB)).rejects.toEqual(code('forbidden'))
        await expect(b.createDefect(input())).rejects.toEqual(code('forbidden'))
      })
      it('정지된 회원은 다시 신청하거나 반려를 거쳐 정지를 풀 수 없다', async () => {
        await b.requestUnit(request)
        await admin.adminSuspendMember(world.uid.residentB, '사유')
        await expect(b.requestUnit(request)).rejects.toEqual(code('forbidden'))
        await expect(admin.adminRejectMember(world.uid.residentB, '사유')).rejects.toEqual(code('conflict'))
        await expect(admin.adminApproveMember(world.uid.residentB)).rejects.toEqual(code('conflict'))
      })
      it('호수 변경은 승인 전까지 새 호수를 열지 않고, 승인되면 옛 호수를 닫는다', async () => {
        await b.requestUnit(request)
        await expect(b.getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
        await admin.adminApproveMember(world.uid.residentB)
        await expect(b.getDefect(world.ids.defectA)).resolves.toBeTruthy()
        await expect(b.getDefect(world.ids.defectB)).rejects.toEqual(code('not_found'))
      })
      it('신청 내용에 역할과 승인을 끼워 넣어도 권한이 생기지 않는다', async () => {
        const pending = world.as('pending')
        await pending.requestUnit({ ...request, role: 'admin', approval: 'approved', unitId: world.ids.unitA } as UnitRequest)
        await expect(pending.me()).resolves.toMatchObject({ role: 'resident', approval: 'pending', unit: null })
        await expect(pending.listDefects()).rejects.toEqual(code('forbidden'))
      })
      it('이메일을 확인하지 않은 계정은 승인할 수 없다', async () => {
        await expect(admin.adminApproveMember(world.uid.unverified)).rejects.toEqual(code('conflict'))
      })
      it('가입 신청으로 이미 있는 호수의 평면 타입을 바꾸지 못한다', async () => {
        const typeOf = async () => (await admin.adminUnits()).find((unit) => unit.id === world.ids.unitA)
        const before = await typeOf()
        await world.as('pending').requestUnit({ ...request, planType: '59A', mirrored: true })
        await admin.adminApproveMember(world.uid.pending)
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
        await admin.adminApproveMember(world.uid.pending)
        expect((await world.as('pending').me()).unit).toMatchObject({ planType: '74A', mirrored: false })
      })
      it('추정이던 방향만 승인할 때 신청한 값으로 정해진다', async () => {
        await world.as('pending').requestUnit({ ...request, ...world.ids.guessedUnit, mirrored: false })
        await admin.adminApproveMember(world.uid.pending)
        expect((await world.as('pending').me()).unit).toMatchObject({ mirrored: false, isOrientationChecked: true })
      })
    })

    it('받은 객체를 고쳐도 저장된 자료는 바뀌지 않는다', async () => {
      const me = await a.me()
      me.role = 'admin'
      await expect(a.me()).resolves.toMatchObject({ role: 'resident' })
    })
  })
}
