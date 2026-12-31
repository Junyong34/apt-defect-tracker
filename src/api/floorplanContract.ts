import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_PLAN_BYTES } from '../domain/validate'
import { code, describeRules, type MemberWorld, type Rule, type Who } from './memberContract'
import type { Api } from './types'

/** 크기 정보만 든 JPEG. extra는 그림을 구별하거나 용량을 늘릴 때 뒤에 붙인다. */
export const planBytes = (width: number, height: number, extra: number[] = []) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, ...extra])
const planJpeg = (...args: Parameters<typeof planBytes>) => new Blob([planBytes(...args)], { type: 'image/jpeg' })

/** 도면 기능마다 필요한 권한. 74A 도면은 준비된 자료에 있다. */
export const floorplanRules = {
  // 가입하면서 방향을 골라야 하므로 승인 전에도 본다.
  floorplan: { needs: 'member', call: (api) => api.floorplan('74A') },
  adminFloorplans: { needs: 'superAdmin', call: (api) => api.adminFloorplans() },
  adminSetFloorplan: {
    needs: 'superAdmin',
    call: async (api, world) => {
      const { width, height } = (await world.as('superAdmin').floorplan('74A'))!
      await api.adminSetFloorplan('74A', planJpeg(width, height), planJpeg(width, height))
    },
  },
} satisfies Partial<Record<keyof Api, Rule<MemberWorld>>>

/** 도면에 대한 약속. 초안용 가짜 서버와 실제 Supabase(supabase/tests)에 똑같이 돌린다. */
export function describeFloorplanContract(name: string, createWorld: () => MemberWorld | Promise<MemberWorld>) {
  describe(`${name}: 도면 권한 약속`, () => {
    describeRules(floorplanRules, createWorld, ({ as }) => Promise.all([as('superAdmin').adminFloorplans(), as('superAdmin').adminLogs()]))

    let world: MemberWorld
    let boss: Api
    beforeEach(async () => {
      world = await createWorld()
      boss = world.as('superAdmin')
    })

    it('하자 위치가 어긋날 도면이나 JPEG이 아닌 파일로는 바꾸지 못한다', async () => {
      const { width, height } = (await boss.floorplan('74A'))!
      const good = planJpeg(width, height)
      const svg = new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' })
      const noSize = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
      const huge = planJpeg(width, height, Array(MAX_PLAN_BYTES).fill(0))
      const bad: [Blob, Blob][] = [
        [good, planJpeg(width, height + 9)], [planJpeg(width, height * 2), planJpeg(width, height * 2)], [planJpeg(0, 0), planJpeg(0, 0)],
        [svg, good], [good, svg], [noSize, noSize], [huge, good], [good, huge], [new Blob([]), good],
      ]
      const before = await boss.adminFloorplans()
      for (const [image, mirrored] of bad) await expect(boss.adminSetFloorplan('74A', image, mirrored)).rejects.toEqual(code('invalid'))
      expect(await boss.adminFloorplans()).toEqual(before)
    })
    it('그림을 바꿔도 방 위치와 기준 크기는 그대로다', async () => {
      const before = (await boss.floorplan('74A'))!
      const bigger = planJpeg(before.width * 2, before.height * 2)
      await boss.adminSetFloorplan('74A', bigger, bigger)
      const after = (await world.as('residentA').floorplan('74A'))!
      expect(after).toEqual({ ...before, image: after.image, mirroredImage: after.mirroredImage })
      expect(after.image).not.toBe(before.image)
      expect((await boss.adminLogs()).some((log) => log.action === '도면 교체' && log.target === '74A')).toBe(true)
    })
    it('처음 올리는 타입은 방 위치 없이 등록되고, 없는 타입은 거절된다', async () => {
      expect(await boss.floorplan('59C')).toBeNull()
      await boss.adminSetFloorplan('59C', planJpeg(300, 200), planJpeg(300, 200))
      expect(await boss.floorplan('59C')).toMatchObject({ type: '59C', width: 300, height: 200, view: [0, 0, 300, 200], rooms: [] })
      await expect(boss.adminSetFloorplan('99Z' as '59C', planJpeg(300, 200), planJpeg(300, 200))).rejects.toEqual(code('invalid'))
    })
    it('승인을 기다리는 사람도 도면은 보지만 바꾸지는 못한다', async () => {
      for (const who of ['pending', 'residentA', 'otherType', 'admin'] as Who[]) {
        expect((await world.as(who).floorplan('74A'))?.rooms.length).toBeGreaterThan(0)
        await expect(world.as(who).adminSetFloorplan('74A', planJpeg(1, 1), planJpeg(1, 1))).rejects.toEqual(code('forbidden'))
      }
    })
  })
}
