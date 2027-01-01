import { expect, it } from 'vitest'
import type { DefectView } from '../../domain/types'
import { COLUMN, lineCount, paginateRows, rowHeight, ROWS_HEIGHT, titleOf } from './defectRows'

const defect = (no: number, over: Partial<DefectView> = {}) =>
  ({
    id: `d-${no}`, no, unit: null, space: '거실', placeDetail: '', part: '벽', symptom: '찍힘', trade: '도배', note: '벽지 찍힘', status: 'open',
    foundOn: '2026-12-04', createdOn: '2027-01-01', updatedOn: '2027-01-01', doneOn: null, ...over,
  }) as DefectView

const many = (count: number, over?: Partial<DefectView>) => Array.from({ length: count }, (_, i) => defect(i + 1, over))

it('목록의 칸 너비를 더하면 종이 폭과 같다', () => {
  expect(Object.values(COLUMN).reduce((sum, width) => sum + width, 0)).toBe(714)
})

it('칸보다 긴 글은 여러 줄로 센다', () => {
  expect(lineCount('거실', 84, 14)).toBe(1)
  expect(lineCount('', 84, 14)).toBe(1)
  expect(lineCount('가'.repeat(30), 84, 14)).toBeGreaterThanOrEqual(5)
})

it.each([true, false])('보통 글은 한 쪽에 17건이 들어간다 (동·호수 %s)', (showUnit) => {
  const unit = { dong: 101, ho: 1203 } as DefectView['unit']
  const defects = many(34, { unit, part: '전기·기기', symptom: '흔들림·빠짐', note: '[예시 2번] 환풍기를 켜면 떨리는 소리가 남', doneOn: '2026-12-28' })
  expect(paginateRows(defects, showUnit).map((page) => page.length)).toEqual([17, 17])
})

it.each<[string, Partial<DefectView>]>([
  ['짧은 글', {}],
  ['긴 위치와 긴 내용', { part: '기타', partDetail: '다'.repeat(30), symptom: '기타', symptomDetail: '라'.repeat(30), placeDetail: '가'.repeat(60), note: '나'.repeat(1000) }],
])('%s: 쪽마다 높이를 넘지 않고 빠지거나 겹치는 하자가 없다', (_, over) => {
  const defects = many(50, over)
  const pages = paginateRows(defects, true)
  expect(pages.flat()).toEqual(defects)
  for (const page of pages) expect(page.reduce((sum, d) => sum + rowHeight(d, true), 0)).toBeLessThanOrEqual(ROWS_HEIGHT)
})

it("'기타'는 직접 적은 말로 보여준다", () => {
  expect(titleOf(defect(1, { part: '기타', partDetail: '빨래 건조대', symptom: '기타', symptomDetail: '커버 누락' }))).toBe('빨래 건조대 커버 누락')
})

it('하자가 없으면 목록 쪽도 없다', () => {
  expect(paginateRows([], false)).toEqual([])
})
