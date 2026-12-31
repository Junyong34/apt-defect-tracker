import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_WAITING_PHOTOS } from '../domain/validate'
import { commonInput, input, type DefectWorld, type defectRules } from './defectContract'
import { code, describeRules, type memberRules, type Rule } from './memberContract'
import type { Api } from './types'

export type PhotoWorld = Omit<DefectWorld, 'ids'> & { ids: DefectWorld['ids'] & Record<'photoA' | 'photoB' | 'pendingPhoto' | 'typePhoto', string> }

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
/** 크기 정보만 든 JPEG */
const planJpeg = (width: number, height: number) => {
  const bytes = [0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]
  return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
}
/** 나머지 기능 전부. 새 기능을 어느 규칙에도 적지 않으면 여기서 타입 검사가 실패한다. */
const rules: { [K in Exclude<keyof Api, keyof typeof memberRules | keyof typeof defectRules>]: Rule<PhotoWorld> } = {
  floorplan: { needs: 'member', call: (api) => api.floorplan('74A') },
  uploadPhoto: { needs: 'resident', call: (api) => api.uploadPhoto(jpeg()) },
  listWaitingPhotos: { needs: 'resident', call: (api) => api.listWaitingPhotos() },
  dropWaitingPhotos: { needs: 'resident', call: (api) => api.dropWaitingPhotos([]) },
  photoUrl: { needs: 'resident', call: (api, { ids }) => api.photoUrl(ids.photoA) },
  adminFloorplans: { needs: 'superAdmin', call: (api) => api.adminFloorplans() },
  adminSetFloorplan: { needs: 'superAdmin', call: async (api, world) => {
    const { width, height } = (await world.as('superAdmin').floorplan('74A'))!
    await api.adminSetFloorplan('74A', planJpeg(width, height), planJpeg(width, height))
  } },
}

/** 사진과 도면에 대한 약속. 파일을 둘 곳(R2)을 붙이기 전이라 초안용 가짜 서버로만 돌린다. 붙이면 실제 서버에도 돌려야 한다. */
export function describePhotoContract(name: string, createWorld: () => PhotoWorld | Promise<PhotoWorld>) {
  describe(`${name}: 사진과 도면 권한 약속`, () => {
    describeRules(rules, createWorld, ({ as }) => Promise.all([as('superAdmin').adminDefects(), as('admin').adminCommon(), as('superAdmin').adminLogs(), as('superAdmin').adminFloorplans()]))

    let world: PhotoWorld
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
      it('사진 주소를 알아도 받지 못한다', async () => {
        await expect(b.photoUrl(world.ids.photoA)).rejects.toEqual(code('not_found'))
        await expect(world.as('spouseA').photoUrl(world.ids.photoA)).resolves.toBeTruthy()
      })
      it('글에서 뺀 사진은 보이지 않지만 남아 있어 같은 글에 다시 넣을 수 있다', async () => {
        const { defectA, photoA } = world.ids
        const { photos } = await a.getDefect(defectA)
        await a.updateDefect(defectA, input())
        for (const who of ['residentA', 'superAdmin'] as const) await expect(world.as(who).photoUrl(photoA)).rejects.toEqual(code('not_found'))
        await a.updateDefect(defectA, input({ photos }))
        await expect(a.photoUrl(photoA)).resolves.toBeTruthy()
      })
      it('지운 글의 사진은 아무도 보지 못하고, 다른 글에 옮길 수 없고, 되살리면 돌아온다', async () => {
        const { defectA, photoA } = world.ids
        await a.deleteDefect(defectA)
        for (const who of ['residentA', 'spouseA', 'superAdmin'] as const) await expect(world.as(who).photoUrl(photoA)).rejects.toEqual(code('not_found'))
        await expect(a.createDefect(input({ photos: [{ id: photoA, kind: 'far', mark: null }] }))).rejects.toEqual(code('invalid'))
        await a.restoreDefect(defectA)
        await expect(a.photoUrl(photoA)).resolves.toBeTruthy()
      })
      it('세대 사진은 최고 관리자만, 타입 사진은 같은 타입만 본다', async () => {
        await expect(boss.photoUrl(world.ids.photoA)).resolves.toBeTruthy()
        for (const id of [world.ids.photoA, world.ids.photoB]) await expect(admin.photoUrl(id)).rejects.toEqual(code('not_found'))
        await expect(a.photoUrl(world.ids.typePhoto)).resolves.toBeTruthy()
        await expect(world.as('otherType').photoUrl(world.ids.typePhoto)).rejects.toEqual(code('not_found'))
      })
      it.each(['adminSuspendMember', 'adminMoveOutMember'] as const)('%s 뒤에는 사진도 막힌다', async (action) => {
        await admin[action](world.uid.residentB, '사유')
        await expect(b.photoUrl(world.ids.photoB)).rejects.toEqual(code('forbidden'))
      })
    })

    describe('도면', () => {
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
  })
}
