import { beforeEach, describe, expect, it } from 'vitest'
import type { DefectInput } from '../domain/types'
import { approve, code, describeRules, request, turnPages, type MemberWorld, type Rule } from './memberContract'
import type { Api } from './types'

export type DefectWorld = Omit<MemberWorld, 'ids'> & {
  /** 준비된 자료의 id. common 글은 모두 A가 썼다. */
  ids: MemberWorld['ids'] & Record<'defectA' | 'defectB' | 'commonApproved' | 'commonPending' | 'commonRejected' | 'typeByB' | 'typePending', string>
}

export const input = (extra: object = {}): DefectInput => ({
  space: '거실',
  placeDetail: '',
  part: '벽',
  partDetail: '',
  symptom: '긁힘',
  symptomDetail: '',
  trade: '',
  note: '시험',
  foundOn: '2026-01-01',
  pin: null,
  photos: [],
  ...extra,
})
export const commonInput = (extra: object = {}) => input({ space: '주차장', ...extra })

/** 하자 글 기능마다 필요한 권한. 구현을 보지 않고 따로 적는다. */
export const defectRules = {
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
  adminStats: { needs: 'superAdmin', call: (api) => api.adminStats() },
  adminDefectPage: { needs: 'superAdmin', call: (api) => api.adminDefectPage({}, 1) },
  adminCommonPage: { needs: 'admin', call: (api) => api.adminCommonPage({}, 1) },
  adminDefects: { needs: 'superAdmin', call: (api) => api.adminDefects() },
  adminCommon: { needs: 'admin', call: (api) => api.adminCommon() },
  adminReviewCommon: { needs: 'admin', call: (api, { ids }) => api.adminReviewCommon(ids.commonPending, 1, true, '') },
} satisfies Partial<Record<keyof Api, Rule<DefectWorld>>>

/** 하자 글에 대한 약속. 초안용 가짜 서버와 실제 Supabase(supabase/tests)에 똑같이 돌린다. */
export function describeDefectContract(name: string, createWorld: () => DefectWorld | Promise<DefectWorld>) {
  describe(`${name}: 하자 글 권한 약속`, () => {
    describeRules(defectRules, createWorld, ({ as }) => {
      const [admin, boss] = [as('admin'), as('superAdmin')]
      return Promise.all([boss.adminDefects(), admin.adminCommon(), as('residentA').listDeleted(), boss.adminLogs()])
    })

    let world: DefectWorld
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
      type Common = Parameters<Api['adminCommonPage']>[0]
      it('세대 하자는 같은 날 같은 번호가 많아도 겹치거나 빠지지 않고, 조건에 맞는 것만 나온다', async () => {
        await b.setDefectStatus(world.ids.defectB, 'done')
        // 두 집에 번호가 나란히 붙어 정렬 값이 겹친다.
        for (let i = 0; i < 11; i += 1) await Promise.all([a.createDefect(input({ trade: i % 2 ? '도배' : '' })), b.createDefect(input({ note: `백분율 ${i}%` }))])
        const all = await boss.adminDefects()
        const page = (filter: Parameters<Api['adminDefectPage']>[0]) => turnPages((n) => boss.adminDefectPage(filter, n))
        const sorted = (rows: { id: string }[]) => rows.map((d) => d.id).sort()
        expect(all.length).toBeGreaterThan(22)
        const paged = await page({})
        expect(sorted(paged)).toEqual(sorted(all))
        expect(paged.find((d) => d.id === world.ids.defectA)).toEqual(all.find((d) => d.id === world.ids.defectA))
        expect(paged.map((d) => d.createdOn)).toEqual(all.map((d) => d.createdOn))
        expect(sorted(await page({ status: 'done' }))).toEqual(sorted(all.filter((d) => d.status === 'done')))
        expect(sorted(await page({ dong: 101 }))).toEqual(sorted(all.filter((d) => d.unit!.dong === 101)))
        expect(sorted(await page({ trade: '' }))).toEqual(sorted(all.filter((d) => d.trade === '')))
        expect(sorted(await page({ trade: '도배', words: '101동 1203호 긁힘' }))).toEqual(sorted(all.filter((d) => d.trade === '도배' && d.unit!.ho === 1203 && d.unit!.dong === 101 && d.symptom === '긁힘')))
        expect(await page({ words: '%' })).toHaveLength(11)
        await expect(boss.adminDefectPage({}, 999)).resolves.toMatchObject({ page: Math.ceil(all.length / 20), total: all.length })
        await expect(boss.adminDefectPage({ words: '가'.repeat(101) }, 1)).rejects.toEqual(code('invalid'))
      })
      it('공용부 글은 대기 중인 것을 오래된 순서로, 나머지는 최근 순서로 준다', async () => {
        await a.createCommon(commonInput({ placeDetail: '지하 2층', note: '새 글' }))
        const all = await admin.adminCommon()
        const page = (filter: Common) => turnPages((n) => admin.adminCommonPage(filter, n))
        const waiting = all.filter((d) => d.review === 'pending')
        expect((await page({})).map((d) => d.id).sort()).toEqual(all.map((d) => d.id).sort())
        const queue = await page({ isWaiting: true })
        expect(queue.map((d) => d.id).sort()).toEqual(waiting.map((d) => d.id).sort())
        expect(queue.map((d) => d.createdOn)).toEqual(waiting.map((d) => d.createdOn).sort())
        expect(queue.at(-1)).toMatchObject({ note: '새 글' })
        await expect(admin.adminCommonPage({ words: '없는 말' }, 1)).resolves.toEqual({ rows: [], total: 0, page: 1, waiting: waiting.length, all: all.length })
        expect((await page({ scope: 'type' })).every((d) => d.scope === 'type')).toBe(true)
        expect((await page({ words: '지하 새' })).map((d) => d.note)).toEqual(['새 글'])
        const open = await page({ status: 'open' })
        expect(open.map((d) => d.id).sort()).toEqual(all.filter((d) => d.scope === 'common' && d.review === 'approved' && d.status === 'open').map((d) => d.id).sort())
        await expect(admin.adminCommonPage({ words: '가'.repeat(101) }, 1)).rejects.toEqual(code('invalid'))
      })
      it('관리자가 공용부 목록의 조건을 꾸며도 세대 하자는 나오지 않고, 지운 글은 건수에도 들지 않는다', async () => {
        await expect(admin.adminCommonPage({ scope: 'unit' } as unknown as Common, 1)).resolves.toMatchObject({ rows: [], total: 0 })
        const { all } = await admin.adminCommonPage({}, 1)
        const { total } = await boss.adminDefectPage({}, 1)
        await a.deleteDefect(world.ids.commonPending)
        await a.deleteDefect(world.ids.defectA)
        await expect(admin.adminCommonPage({}, 1)).resolves.toMatchObject({ all: all - 1, total: all - 1 })
        const left = await boss.adminDefectPage({}, 1)
        expect(left.total).toBe(total - 1)
        expect(left.rows.map((d) => d.id)).not.toContain(world.ids.defectA)
      })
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

    describe('등록과 날짜', () => {
      it('적은 내용이 그대로 돌아오고, 등록일은 고쳐도 바뀌지 않는다', async () => {
        const written = input({ space: '욕실1', part: '바닥', symptom: '틈·단차', trade: '줄눈', note: "  따옴표 ' \" 와\n줄바꿈 <b>  ", pin: { x: 0.123456789, y: 1 } })
        const id = await a.createDefect(written)
        const made = await world.as('spouseA').getDefect(id)
        expect(made).toMatchObject({ ...written, note: written.note.trim(), scope: 'unit', status: 'open', review: null, doneOn: null, deletedOn: null, isMine: false, canEdit: true })
        expect(made.updatedOn).toBe(made.createdOn)
        await a.updateDefect(world.ids.defectA, input({ note: '고침' }))
        const { createdOn, updatedOn, note, version } = await a.getDefect(world.ids.defectA)
        expect({ note, version }).toEqual({ note: '고침', version: 2 })
        expect(updatedOn > createdOn).toBe(true)
      })
      it("'기타'에 직접 적은 말은 따로 저장되고, 다른 것을 고르면 버려진다", async () => {
        const other = { part: '기타', partDetail: ' 빨래 건조대 ', symptom: '기타', symptomDetail: "커버 ' 누락", note: '' }
        const saved = { ...other, partDetail: '빨래 건조대' }
        for (const [create, extra] of [[a.createDefect, {}], [a.createType, {}], [a.createCommon, { space: '기타', placeDetail: '정문 옆' }]] as const) {
          const id = await create(input({ ...other, ...extra }))
          await expect(a.getDefect(id)).resolves.toMatchObject({ ...saved, ...extra })
          await a.updateDefect(id, input({ ...extra, part: '벽', partDetail: '남은 말', symptomDetail: '남은 말' }))
          await expect(a.getDefect(id)).resolves.toMatchObject({ part: '벽', partDetail: '', symptom: '긁힘', symptomDetail: '' })
          await a.updateDefect(id, input({ ...other, ...extra }))
          await expect(a.getDefect(id)).resolves.toMatchObject(saved)
        }
        for (const words of ['건조대 누락', '기타']) {
          await expect(boss.adminDefectPage({ words }, 1)).resolves.toMatchObject({ total: 1 })
          await expect(admin.adminCommonPage({ words }, 1)).resolves.toMatchObject({ total: 2 })
        }
      })
      it("직접 적는 칸이 생기기 전처럼 설명만 적은 '기타'도 받는다", async () => {
        const id = await a.createDefect(input({ symptom: '기타', symptomDetail: undefined, partDetail: undefined, note: '소리가 남' }))
        const made = await a.getDefect(id)
        expect(made).toMatchObject({ symptom: '기타', symptomDetail: '', partDetail: '' })
        await a.updateDefect(id, { ...input(made), pin: { x: 0.5, y: 0.5 } })
        await expect(a.getDefect(id)).resolves.toMatchObject({ symptom: '기타', note: '소리가 남', pin: { x: 0.5, y: 0.5 } })
      })
      it('완료하면 완료일이 생기고, 되돌리면 비워진다', async () => {
        const { id } = await a.getDefect(world.ids.defectA)
        await a.setDefectStatus(id, 'done')
        const done = await a.getDefect(id)
        expect(done).toMatchObject({ status: 'done', doneOn: done.updatedOn })
        await a.setDefectStatus(id, 'open')
        await expect(a.getDefect(id)).resolves.toMatchObject({ status: 'open', doneOn: null })
      })
      it('관리자는 공개된 시설 글의 상태를 바꾸고 기록이 남는다. 세대 하자의 상태는 기록에 올리지 않는다', async () => {
        await a.setDefectStatus(world.ids.defectA, 'doing')
        const before = await boss.adminLogs()
        await admin.setDefectStatus(world.ids.commonApproved, 'done')
        await expect(b.getDefect(world.ids.commonApproved)).resolves.toMatchObject({ status: 'done' })
        const logs = await boss.adminLogs()
        expect(logs).toHaveLength(before.length + 1)
        expect(logs[0].action).toBe('처리 상태: 완료')
        expect(JSON.stringify(before)).not.toContain('처리 상태')
        await expect(admin.setDefectStatus(world.ids.commonPending, 'done')).rejects.toEqual(code('not_found'))
      })
      it('호수가 없는 관리자는 세대 글과 타입 글을 만들 수 없고 시설 글은 만들 수 있다', async () => {
        await expect(admin.createDefect(input())).rejects.toEqual(code('forbidden'))
        await expect(admin.createType(input())).rejects.toEqual(code('forbidden'))
        await expect(admin.createCommon(commonInput())).resolves.toBeTruthy()
      })
      it.each<[string, object]>([
        ['없는 공간', { space: '주차장' }],
        ['없는 부위', { part: 'x' }],
        ['부위에 맞지 않는 공종', { trade: '마루' }],
        ['없는 증상', { symptom: 'x' }],
        ['글자가 아닌 설명', { note: { a: 1 } }],
        ['너무 긴 설명', { note: '가'.repeat(1001) }],
        ['아무것도 적지 않은 증상 기타', { symptom: '기타', symptomDetail: '  ', note: '  ' }],
        ['어디인지 적지 않은 부위 기타', { part: '기타', partDetail: '  ' }],
        ['칸을 빼고 보낸 부위 기타', { part: '기타', partDetail: undefined }],
        ['너무 길게 적은 부위', { part: '기타', partDetail: '가'.repeat(31) }],
        ['너무 길게 적은 증상', { symptom: '기타', symptomDetail: '가'.repeat(31) }],
        ['글자가 아닌 직접 입력', { symptom: '기타', symptomDetail: null }],
        ['미래의 발견일', { foundOn: '2999-01-01' }],
        ['없는 날짜', { foundOn: '2026-02-30' }],
        ['글자가 붙은 날짜', { foundOn: "2026-02-01'--" }],
        ['도면 밖 위치', { pin: { x: 1.01, y: 0 } }],
        ['글자로 적은 위치', { pin: { x: '0', y: 0 } }],
        ['한쪽만 있는 위치', { pin: { x: 0.5 } }],
        ['목록이 아닌 사진', { photos: 'x' }],
      ])('%s은(는) 등록할 때도 고칠 때도 거절한다', async (_name, extra) => {
        const before = await a.listDefects()
        await expect(a.createDefect(input(extra))).rejects.toEqual(code('invalid'))
        await expect(a.updateDefect(world.ids.defectA, input(extra))).rejects.toEqual(code('invalid'))
        expect(await a.listDefects()).toEqual(before)
      })
      it('관리자 홈의 건수는 지운 글과 승인 전 글을 빼고 센다', async () => {
        const before = await admin.adminSummary()
        const id = await a.createCommon(commonInput())
        await expect(admin.adminSummary()).resolves.toMatchObject({ waitingCommon: before.waitingCommon + 1, common: before.common })
        await a.deleteDefect(id)
        await expect(admin.adminSummary()).resolves.toEqual(before)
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
      it('다른 타입 입주민은 글과 목록 모두 보지 못한다', async () => {
        const other = world.as('otherType')
        expect((await a.listType()).map((d) => d.id)).toContain(world.ids.typeByB)
        await expect(other.getDefect(world.ids.typeByB)).rejects.toEqual(code('not_found'))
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
      it('지우면 가족, 관리자, 목록, 집계에서 모두 사라지고 되살리면 그대로 돌아온다', async () => {
        const { defectA } = world.ids
        const before = await a.getDefect(defectA)
        const counts = await boss.adminStats()
        await world.as('spouseA').deleteDefect(defectA)
        for (const who of ['residentA', 'spouseA', 'superAdmin'] as const) await expect(world.as(who).getDefect(defectA)).rejects.toEqual(code('not_found'))
        expect([...(await a.listDefects()), ...(await boss.adminDefects())].map((d) => d.id)).not.toContain(defectA)
        expect((await boss.adminStats()).unit).not.toEqual(counts.unit)
        expect((await a.listDeleted()).map((d) => d.id)).toEqual([defectA])
        await a.restoreDefect(defectA)
        expect(await a.getDefect(defectA)).toEqual(before)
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
      it('지운 글은 고치거나 승인할 수 없다', async () => {
        await a.deleteDefect(world.ids.defectA)
        await a.deleteDefect(world.ids.commonPending)
        await expect(a.updateDefect(world.ids.defectA, input())).rejects.toEqual(code('not_found'))
        await expect(a.setDefectStatus(world.ids.defectA, 'done')).rejects.toEqual(code('not_found'))
        await expect(admin.adminReviewCommon(world.ids.commonPending, 1, true, '')).rejects.toEqual(code('not_found'))
      })
      it('공개된 공용부 글은 글쓴이도 지우지 못하고, 되살린 글은 승인 상태가 바뀌지 않는다', async () => {
        await expect(a.deleteDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
        await a.deleteDefect(world.ids.commonPending)
        await a.restoreDefect(world.ids.commonPending)
        await expect(a.getDefect(world.ids.commonPending)).resolves.toMatchObject({ review: 'pending' })
        await expect(b.getDefect(world.ids.commonPending)).rejects.toEqual(code('not_found'))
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
        await expect(boss.updateDefect(world.ids.defectA, input())).rejects.toEqual(code('not_found'))
        await expect(boss.setDefectStatus(world.ids.defectA, 'done')).rejects.toEqual(code('not_found'))
      })
      it('관리자는 다른 집의 글을 주소를 알아도 보지 못한다', async () => {
        for (const id of [world.ids.defectA, world.ids.defectB, 'no-such-id']) await expect(admin.getDefect(id)).rejects.toEqual(code('not_found'))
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
    })

    describe('회원 상태가 바뀌면 바로 반영된다', () => {
      it.each(['adminSuspendMember', 'adminMoveOutMember'] as const)('%s 뒤에는 이미 열어 둔 화면의 요청도 막힌다', async (action) => {
        await expect(b.getDefect(world.ids.defectB)).resolves.toBeTruthy()
        await admin[action](world.uid.residentB, '사유')
        await expect(b.getDefect(world.ids.defectB)).rejects.toEqual(code('forbidden'))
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
