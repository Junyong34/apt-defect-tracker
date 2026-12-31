import { expect, it } from 'vitest'
import { fitInside } from './shrinkPhoto'

it.each([
  [4000, 3000, 1600, 1200],
  [3000, 4000, 1200, 1600],
  [800, 600, 800, 600],
])('%i×%i → %i×%i', (width, height, w, h) => {
  expect(fitInside(width, height)).toEqual({ width: w, height: h })
})
