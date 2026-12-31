import { beforeEach, describe, expect, it } from 'vitest'
import type { DefectInput } from '../domain/types'
import { MAX_WAITING_PHOTOS } from '../domain/validate'
import { approve, code, describeRules, memberRules, request, type MemberWorld, type Rule } from './memberContract'
import type { Api } from './types'

export type World = Omit<MemberWorld, 'ids'> & {
  /** 준비된 자료의 id. common 글은 모두 A가 썼다. */
  ids: MemberWorld['ids'] & { defectA: string; defectB: string; photoA: string; photoB: string; commonApproved: string; commonPending: string; commonRejected: string; pendingPhoto: string; typeByB: string; typePhoto: string; typePending: string }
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

/** 기능마다 필요한 권한. 구현을 보지 않고 따로 적는다. 기능을 추가하고 여기에 안 적으면 타입 검사가 실패한다. */
const rules: { [K in Exclude<keyof Api, keyof typeof memberRules>]: Rule<World> } = {
  floorplan: { needs: 'member', call: (api) => api.floorplan('74A') },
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
  adminStats: { needs: 'superAdmin', call: (api) => api.adminStats() },
  adminDefects: { needs: 'superAdmin', call: (api) => api.adminDefects() },
  adminCommon: { needs: 'admin', call: (api) => api.adminCommon() },
  adminReviewCommon: { needs: 'admin', call: (api, { ids }) => api.adminReviewCommon(ids.commonPending, 1, true, '') },
  adminFloorplans: { needs: 'superAdmin', call: (api) => api.adminFloorplans() },
  adminSetFloorplan: { needs: 'superAdmin', call: async (api, world) => {
    const { width, height } = (await world.as('superAdmin').floorplan('74A'))!
    await api.adminSetFloorplan('74A', planJpeg(width, height), planJpeg(width, height))
  } },
}

/**
 * 데이터를 내주는 쪽이 반드시 지켜야 할 약속. 하자 글과 사진 부분이며 지금은 브라우저 안의 가짜 서버로만 돌린다.
 * 서버를 붙이면 실제 API에도 돌려야 한다. 회원 부분은 memberContract.ts에 있고 실제 Supabase로도 돌린다.
 */
export function describeApiContract(name: string, createWorld: () => World | Promise<World>) {
  describe(`${name}: 권한 약속`, () => {
    describeRules(rules, createWorld, ({ as }) => {
      const [admin, boss] = [as('admin'), as('superAdmin')]
      return Promise.all([boss.adminDefects(), admin.adminCommon(), boss.adminLogs(), boss.adminFloorplans()])
    })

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
      it('세대 글을 공용부 승인으로 공개할 수 없다', async () => {
        await expect(admin.adminReviewCommon(world.ids.defectA, 1, true, '')).rejects.toEqual(code('not_found'))
      })
      it('공개를 취소한 글은 바로 다른 입주민에게 보이지 않는다', async () => {
        await expect(b.getDefect(world.ids.commonApproved)).resolves.toBeTruthy()
        const { version } = await admin.getDefect(world.ids.commonApproved)
        await admin.adminReviewCommon(world.ids.commonApproved, version, false, '얼굴이 보임')
        await expect(b.getDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
        expect((await b.listCommon()).map((d) => d.id)).not.toContain(world.ids.commonApproved)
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
    })

    describe('회원 상태가 바뀌면 바로 반영된다', () => {
      it.each(['adminSuspendMember', 'adminMoveOutMember'] as const)('%s 뒤에는 이미 열어 둔 화면의 요청도 막힌다', async (action) => {
        await expect(b.getDefect(world.ids.defectB)).resolves.toBeTruthy()
        await admin[action](world.uid.residentB, '사유')
        await expect(b.getDefect(world.ids.defectB)).rejects.toEqual(code('forbidden'))
        await expect(b.photoUrl(world.ids.photoB)).rejects.toEqual(code('forbidden'))
        await expect(b.createDefect(input())).rejects.toEqual(code('forbidden'))
      })
      it('호수 변경은 승인 전까지 새 호수를 열지 않고, 승인되면 옛 호수를 닫는다', async () => {
        await b.requestUnit(request)
        await expect(b.getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
        await approve(admin, world.uid.residentB)
        await expect(b.getDefect(world.ids.defectA)).resolves.toBeTruthy()
        await expect(b.getDefect(world.ids.defectB)).rejects.toEqual(code('not_found'))
      })
    })
  })
}
