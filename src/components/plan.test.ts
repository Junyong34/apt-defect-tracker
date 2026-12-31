import { describe, expect, it } from 'vitest'
import { demoFloorplan } from '../demo/floorplans'
import { createDemoDb } from '../demo/fixtures'
import { pinsOf } from '../pages/resident/pinsOf'
import { flipX, overlappingPins } from './plan'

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
