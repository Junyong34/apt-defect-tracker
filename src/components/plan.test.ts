import { describe, expect, it } from 'vitest'
import { demoFloorplan } from '../demo/floorplans'
import { createDemoDb } from '../demo/fixtures'
import { pinsOf } from '../pages/resident/pinsOf'
import { clusterPins, flipX, overlappingPins, spreadPins, zoomBox, zoomedBox, type Pin } from './plan'

it('좌우 반전은 x만 뒤집고, 두 번 하면 원래 자리다', () => {
  const at = { x: 0.25, y: 0.75 }
  expect(flipX(at, true)).toEqual({ x: 0.75, y: 0.75 })
  expect(flipX(flipX(at, true), true)).toEqual(at)
  expect(flipX(at, false)).toEqual(at)
})

describe('overlappingPins', () => {
  const plan = demoFloorplan('74A')!
  const db = createDemoDb()
  const unitDefects = db.defects
    .filter((d) => d.scope === 'unit' && d.unitId === 'unit-1')
    .map((d) => ({ ...d, unit: null, isMine: false, canEdit: false, canSetStatus: false, canDelete: false, households: 0, isMarkedSame: false, canMarkSame: false }))
  const pins = pinsOf(unitDefects)

  it('좁은 미리보기(288px)에서 터치 영역이 겹치는 핀은 후보를 모두 반환한다', () => {
    const near3 = overlappingPins(pins, 'unit-1-3', plan, plan.view, false, 288)
    expect(near3.map((p) => p.no)).toEqual([3, 5])

    const near2 = overlappingPins(pins, 'unit-1-2', plan, plan.view, false, 288)
    expect(near2.map((p) => p.no)).toEqual([2, 7])
  })

  it('넓은 화면(600px)에서 충분히 떨어진 핀은 자기 자신만 반환한다', () => {
    const near3 = overlappingPins(pins, 'unit-1-3', plan, plan.view, false, 600)
    expect(near3.map((p) => p.no)).toEqual([3])

    const near1 = overlappingPins(pins, 'unit-1-1', plan, plan.view, false, 288)
    expect(near1.map((p) => p.no)).toEqual([1])
  })

  it('좌우 반전 세대에서도 겹침과 비겹침을 동일하게 판별한다', () => {
    const mirroredOverlap = overlappingPins(pins, 'unit-1-3', plan, plan.view, true, 288)
    expect(mirroredOverlap.map((p) => p.no)).toEqual([3, 5])

    const mirroredSeparate = overlappingPins(pins, 'unit-1-3', plan, plan.view, true, 600)
    expect(mirroredSeparate.map((p) => p.no)).toEqual([3])
  })
})

describe('clusterPins · spreadPins · zoomedBox', () => {
  const plan = demoFloorplan('74A')!
  const closePins: Pin[] = [
    { id: 'a', no: 1, status: 'open', at: { x: 0.1, y: 0.15 }, label: '1번 현관' },
    { id: 'b', no: 2, status: 'open', at: { x: 0.65, y: 0.5 }, label: '2번 거실' },
    { id: 'c', no: 3, status: 'doing', at: { x: 0.66, y: 0.51 }, label: '3번 거실' },
    { id: 'd', no: 4, status: 'done', at: { x: 0.65, y: 0.5 }, label: '4번 거실' },
  ]

  it('시각적으로 겹치는 핀을 클러스터로 묶고, 확대하면 개별 핀으로 풀린다', () => {
    const narrow = clusterPins(closePins, plan, plan.view, false, 300, 26)
    expect(narrow.map((c) => c.pins.map((p) => p.no))).toEqual([[1], [2, 3, 4]])

    const mirrored = clusterPins(closePins, plan, plan.view, true, 300, 26)
    expect(mirrored.map((c) => c.pins.map((p) => p.no))).toEqual([[1], [2, 3, 4]])

    const separated: Pin[] = [
      { id: 'x', no: 1, status: 'open', at: { x: 0.58, y: 0.5 }, label: '1번' },
      { id: 'y', no: 2, status: 'open', at: { x: 0.64, y: 0.5 }, label: '2번' },
    ]
    expect(clusterPins(separated, plan, plan.view, false, 300, 26)).toHaveLength(1)
    expect(clusterPins(separated, plan, zoomBox(plan, '거실'), false, 600, 26)).toHaveLength(2)
  })

  it('spreadPins는 원본 좌표를 바꾸지 않고 겹친 핀을 경계 안에서 분산 배치한다', () => {
    const result = spreadPins(closePins, plan, plan.view, false, 600, 28)
    expect(closePins[1].at).toEqual({ x: 0.65, y: 0.5 })
    expect(result[0].isDisplaced).toBe(false)

    const clustered = result.slice(1)
    expect(clustered.some((item) => item.isDisplaced)).toBe(true)
    const pxPerUnit = 600 / plan.view[2]
    for (let i = 0; i < clustered.length; i += 1) {
      expect(clustered[i].display.x).toBeGreaterThanOrEqual(plan.view[0])
      expect(clustered[i].display.x).toBeLessThanOrEqual(plan.view[0] + plan.view[2])
      for (let j = i + 1; j < clustered.length; j += 1) {
        const distPx = Math.hypot(clustered[i].display.x - clustered[j].display.x, clustered[i].display.y - clustered[j].display.y) * pxPerUnit
        expect(distPx).toBeGreaterThanOrEqual(24)
      }
    }
  })

  it('zoomedBox는 배율에 따라 범위를 좁히고 이동 범위를 도면 경계 안으로 제한한다', () => {
    expect(zoomedBox(plan.view, 1, { x: 100, y: 100 })).toEqual(plan.view)
    const zoomed = zoomedBox(plan.view, 2, { x: 9999, y: -9999 })
    expect(zoomed).toEqual([400, 0, 400, 250])
  })
})
