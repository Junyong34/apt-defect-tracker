import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { describeFloorplanContract, planBytes } from '../../src/api/floorplanContract'
import { closeAll, createWorld, sql } from './local'

describeFloorplanContract('실제 Supabase', createWorld)
afterAll(closeAll)

describe('도면 그림', () => {
  let world: Awaited<ReturnType<typeof createWorld>>
  beforeEach(async () => {
    world = await createWorld()
  })
  const ask = async (who: 'residentA' | 'suspended', known: string | null) => (await world.client(who).rpc('floorplan', { plan_type: '74A', known })).data

  it('올린 그림이 한 바이트도 바뀌지 않고 돌아온다', async () => {
    const bytes = planBytes(800, 500, Array.from({ length: 70_000 }, (_, i) => i % 256))
    const file = new Blob([bytes], { type: 'image/jpeg' })
    await world.as('superAdmin').adminSetFloorplan('74A', file, new Blob([planBytes(800, 500)], { type: 'image/jpeg' }))
    const plan = await world.as('residentA').floorplan('74A')
    expect(plan?.image).toBe(`data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`)
    expect(plan?.mirroredImage).toBe(`data:image/jpeg;base64,${Buffer.from(planBytes(800, 500)).toString('base64')}`)
  })
  it('받아 둔 그림과 같을 때만 그림을 빼고 보낸다', async () => {
    const { version, image } = await ask('residentA', null)
    expect(image).toBeTruthy()
    expect(await ask('residentA', version)).not.toHaveProperty('image')
    expect(await ask('residentA', 'old')).toHaveProperty('image')
    const file = new Blob([planBytes(800, 500, [1])], { type: 'image/jpeg' })
    await world.as('superAdmin').adminSetFloorplan('74A', file, file)
    expect(await ask('residentA', version)).toHaveProperty('image')
  })
  it('화면은 받아 둔 그림을 다시 쓰고, 그림이 바뀌면 새로 받는다', async () => {
    const stored = new Map<string, string>()
    vi.stubGlobal('caches', { open: async () => ({
      match: async (key: string) => (stored.has(key) ? new Response(stored.get(key)) : undefined),
      put: async (key: string, response: Response) => void stored.set(key, await response.text()),
    }) })
    try {
      const api = world.as('residentA')
      const first = await api.floorplan('74A')
      expect(stored.size).toBe(1)
      expect(await api.floorplan('74A')).toEqual(first)
      const file = new Blob([planBytes(800, 500, [7])], { type: 'image/jpeg' })
      await world.as('superAdmin').adminSetFloorplan('74A', file, file)
      const next = await api.floorplan('74A')
      expect(next?.image).not.toBe(first?.image)
      expect(await api.floorplan('74A')).toEqual(next)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('base64가 아닌 글자와 빈 값은 거절한다', async () => {
    const good = Buffer.from(planBytes(800, 500)).toString('base64')
    for (const bad of [null, '', '%%%', `${good}'); drop table private.members; --`]) {
      const { error } = await world.client('superAdmin').rpc('admin_set_floorplan', { plan_type: '74A', image: bad, mirrored_image: good })
      expect(error).toBeTruthy()
    }
    const [{ count }] = await sql`select count(*)::int as count from private.members`
    expect(count).toBeGreaterThan(0)
  })
})
