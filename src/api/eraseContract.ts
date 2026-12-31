import { beforeEach, describe, expect, it } from 'vitest'
import { input } from './defectContract'
import { approve, code, describeRules, request, type Rule, type Who } from './memberContract'
import type { PhotoWorld } from './photoContract'
import type { Api, ErasePreview } from './types'

const nothing: ErasePreview = { posts: 0, photos: 0, sharedPosts: 0, sharedPhotos: 0, sharedWith: [] }
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })

export const eraseRules = {
  adminErasePreview: { needs: 'superAdmin', call: (api, { uid }) => api.adminErasePreview(uid.suspended) },
  adminEraseMember: { needs: 'superAdmin', call: (api, { uid }) => api.adminEraseMember(uid.suspended, '한지우', nothing, null) },
  adminErasedPhotos: { needs: 'superAdmin', call: (api) => api.adminErasedPhotos() },
  adminSweepPhotos: { needs: 'superAdmin', call: (api) => api.adminSweepPhotos() },
} satisfies Partial<Record<keyof Api, Rule<PhotoWorld>>>

/** 요청받은 회원의 완전 삭제에 대한 약속. 초안용 가짜 서버와 실제 DB에 똑같이 돌린다. */
export function describeEraseContract(name: string, createWorld: () => PhotoWorld | Promise<PhotoWorld>) {
  describe(`${name}: 완전 삭제 약속`, () => {
    describeRules(eraseRules, createWorld, ({ as }) => Promise.all([as('superAdmin').adminMembers(), as('superAdmin').adminDefects(), as('admin').adminCommon(), as('superAdmin').adminLogs()]))

    let world: PhotoWorld
    let boss: Api
    beforeEach(async () => {
      world = await createWorld()
      boss = world.as('superAdmin')
    })
    const suspend = (who: Who) => boss.adminSuspendMember(world.uid[who], '삭제 요청')
    const nameOf = async (who: Who) => (await boss.adminMembers()).find((m) => m.uid === world.uid[who])!.name
    const erase = async (who: Who, keepShared: boolean | null) => boss.adminEraseMember(world.uid[who], await nameOf(who), await boss.adminErasePreview(world.uid[who]), keepShared)
    const everything = () => Promise.all([boss.adminMembers(), boss.adminDefects(), boss.adminCommon(), boss.adminLogs()])

    it('혼자 사는 회원을 지우면 글, 공용부 글, 사진, 회원이 모두 사라지고 기록에는 이름이 남지 않는다', async () => {
      const name = await nameOf('residentB')
      await suspend('residentB')
      const preview = await boss.adminErasePreview(world.uid.residentB)
      expect(preview).toMatchObject({ sharedPosts: 0, sharedPhotos: 0, sharedWith: [] })
      expect(preview.posts).toBeGreaterThan(1)
      expect(preview.photos).toBeGreaterThan(1)
      const { photoBytes } = await boss.adminStats()

      await erase('residentB', null)
      for (const id of [world.ids.defectB, world.ids.typeByB]) await expect(boss.getDefect(id)).rejects.toEqual(code('not_found'))
      for (const id of [world.ids.photoB, world.ids.typePhoto]) await expect(boss.photoUrl(id)).rejects.toEqual(code('not_found'))
      expect((await boss.adminMembers()).map((m) => m.uid)).not.toContain(world.uid.residentB)
      expect((await boss.adminStats()).photoBytes).toBeLessThan(photoBytes)
      const logs = await boss.adminLogs()
      expect(JSON.stringify(logs)).not.toContain(name)
      expect(JSON.stringify(logs)).not.toContain(world.uid.residentB)
      expect(logs[0]).toMatchObject({ action: '회원 완전 삭제', target: '삭제된 회원', targetUid: null, reason: `글 ${preview.posts}건, 사진 ${preview.photos}장` })
      expect(logs[1]).toMatchObject({ action: '일시 정지', target: '삭제된 회원', targetUid: null, reason: '' })
      await expect(world.as('residentB').me()).rejects.toEqual(code('unauthenticated'))
    })

    it('같은 집에 다른 회원이 있으면 무엇을 할지 고르기 전에는 지우지 않는다', async () => {
      await suspend('residentA')
      const preview = await boss.adminErasePreview(world.uid.residentA)
      expect(preview.sharedPosts).toBeGreaterThan(0)
      expect(preview.sharedPhotos).toBeGreaterThan(0)
      expect(preview.sharedWith).toEqual([expect.stringContaining(await nameOf('spouseA'))])
      const before = await everything()
      await expect(erase('residentA', null)).rejects.toEqual(code('invalid'))
      expect(await everything()).toEqual(before)
    })

    it('남기기로 하면 가족은 그 집 글과 사진을 그대로 보고 고치며, 공용부 글은 지워진다', async () => {
      const spouse = world.as('spouseA')
      const before = await spouse.listDefects()
      await suspend('residentA')
      await erase('residentA', true)
      expect(await spouse.listDefects()).toEqual(before)
      await expect(spouse.photoUrl(world.ids.photoA)).resolves.toBeTruthy()
      await spouse.updateDefect(world.ids.defectA, input({ note: '이어서 씀' }))
      await expect(spouse.getDefect(world.ids.defectA)).resolves.toMatchObject({ note: '이어서 씀', isMine: false, canEdit: true })
      await expect(boss.getDefect(world.ids.commonApproved)).rejects.toEqual(code('not_found'))
      await expect(boss.photoUrl(world.ids.pendingPhoto)).rejects.toEqual(code('not_found'))
    })

    it('남긴 글은 그 집의 마지막 회원을 지울 때 함께 지워진다', async () => {
      await suspend('residentA')
      await erase('residentA', true)
      await suspend('spouseA')
      await expect(boss.adminErasePreview(world.uid.spouseA)).resolves.toMatchObject({ sharedPosts: 0 })
      await erase('spouseA', null)
      await expect(boss.getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
      await expect(boss.photoUrl(world.ids.photoA)).rejects.toEqual(code('not_found'))
    })

    it('함께 지우기로 하면 가족의 글은 남고, 그 회원의 글과 거기 붙은 가족 사진, 가족 글에 붙인 사진은 지워진다', async () => {
      const [a, spouse] = [world.as('residentA'), world.as('spouseA')]
      const [bySpouse, byA] = [await spouse.uploadPhoto(jpeg()), await a.uploadPhoto(jpeg())]
      const { photos } = await a.getDefect(world.ids.defectA)
      await spouse.updateDefect(world.ids.defectA, input({ photos: [...photos, { id: bySpouse, kind: 'near', mark: null }] }))
      const theirs = await spouse.createDefect(input({ note: '배우자의 글' }))
      const own = await spouse.uploadPhoto(jpeg())
      await spouse.updateDefect(theirs, input({ photos: [{ id: own, kind: 'far', mark: null }] }))
      await a.updateDefect(theirs, input({ photos: [{ id: own, kind: 'far', mark: null }, { id: byA, kind: 'near', mark: null }] }))

      await suspend('residentA')
      await erase('residentA', false)
      await expect(spouse.getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
      for (const id of [bySpouse, byA]) await expect(spouse.photoUrl(id)).rejects.toEqual(code('not_found'))
      expect((await spouse.getDefect(theirs)).photos).toEqual([{ id: own, kind: 'far', mark: null }])
      await expect(spouse.photoUrl(own)).resolves.toBeTruthy()
    })

    it('이사한 회원의 글이 옛집에 남아 있으면, 지금 그 집에 사는 회원을 알려준다', async () => {
      await boss.adminMoveOutMember(world.uid.residentB, '이사')
      await world.as('pending').requestUnit({ ...request, ho: 1204 })
      await approve(boss, world.uid.pending)
      const preview = await boss.adminErasePreview(world.uid.residentB)
      expect(preview.sharedPosts).toBeGreaterThan(0)
      expect(preview.sharedWith).toEqual([expect.stringContaining(await nameOf('pending'))])
      await erase('residentB', false)
      await expect(world.as('pending').listDefects()).resolves.toEqual([])
    })

    it('승인된 회원, 관리자, 정지된 관리자, 자기 자신은 지우지 못한다', async () => {
      const before = await everything()
      for (const who of ['residentA', 'admin', 'superAdmin', 'suspendedAdmin'] as const) {
        await expect(boss.adminErasePreview(world.uid[who])).rejects.toEqual(code('conflict'))
        await expect(boss.adminEraseMember(world.uid[who], await nameOf(who), nothing, false)).rejects.toEqual(code('conflict'))
      }
      expect(await everything()).toEqual(before)
    })

    it('이름이 다르거나, 확인한 뒤 가족이 글을 바꿨으면 지우지 않는다', async () => {
      await suspend('residentA')
      const { residentA } = world.uid
      const seen = await boss.adminErasePreview(residentA)
      const name = await nameOf('residentA')
      const before = await everything()
      for (const typed of ['', ' ', `${name}님`, await nameOf('spouseA')]) await expect(boss.adminEraseMember(residentA, typed, seen, true)).rejects.toEqual(code('invalid'))
      for (const odd of [nothing, null, {}] as ErasePreview[]) await expect(boss.adminEraseMember(residentA, name, odd, true)).rejects.toEqual(code('conflict'))
      expect(await everything()).toEqual(before)

      const spouse = world.as('spouseA')
      const id = await spouse.uploadPhoto(jpeg())
      const { photos } = await spouse.getDefect(world.ids.defectA)
      await spouse.updateDefect(world.ids.defectA, input({ photos: [...photos, { id, kind: 'near', mark: null }] }))
      await expect(boss.adminEraseMember(residentA, name, seen, true)).rejects.toEqual(code('conflict'))
      await expect(erase('residentA', true)).resolves.not.toThrow()
    })
  })
}
