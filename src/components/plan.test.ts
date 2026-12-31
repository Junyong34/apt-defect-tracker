import { expect, it } from 'vitest'
import { flipX } from './plan'

it('좌우 반전은 x만 뒤집고, 두 번 하면 원래 자리다', () => {
  const at = { x: 0.25, y: 0.75 }
  expect(flipX(at, true)).toEqual({ x: 0.75, y: 0.75 })
  expect(flipX(flipX(at, true), true)).toEqual(at)
  expect(flipX(at, false)).toEqual(at)
})
