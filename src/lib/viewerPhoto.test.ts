import { expect, it } from 'vitest'
import { markOnImage } from './viewerPhoto'

it('4:3 틀에서 찍은 동그라미를 원본 사진의 같은 자리로 옮긴다', () => {
  expect(markOnImage({ x: 0.25, y: 0.5 }, 1600, 1200)).toEqual({ x: 400, y: 600, unit: 4 })
  // 세로 사진은 틀 좌우에 빈 곳이 생긴다. 사진의 왼쪽 끝은 틀의 0.21875 자리다.
  const portrait = markOnImage({ x: 0.21875, y: 0.5 }, 1200, 1600)
  expect(portrait.x).toBeCloseTo(0)
  expect(portrait.y).toBeCloseTo(800)
})
