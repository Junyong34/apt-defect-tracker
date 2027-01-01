import { describe, expect, it } from 'vitest'
import type { DefectView } from '../../domain/types'
import {
  filterAndSortDefects,
  groupBySpace,
  readResidentFilters,
  roomCountsOf,
  statusCountsOf,
  summarizeSpaces,
  toDefectInput,
} from './defectFilters'

const sample = (overrides: Partial<DefectView> & Pick<DefectView, 'id' | 'no' | 'space'>): DefectView => ({
  scope: 'unit',
  unit: null,
  planType: null,
  placeDetail: '',
  part: '벽',
  partDetail: '',
  symptom: '긁힘',
  symptomDetail: '',
  trade: '도배',
  note: '',
  foundOn: '2027-01-01',
  pin: null,
  photos: [],
  status: 'open',
  review: null,
  reviewReason: '',
  version: 1,
  createdOn: '2027-01-01',
  updatedOn: '2027-01-01',
  doneOn: null,
  deletedOn: null,
  isMine: true,
  canEdit: true,
  canSetStatus: true,
  canDelete: true,
  households: 0,
  isMarkedSame: false,
  canMarkSame: false,
  ...overrides,
})

const defects: DefectView[] = [
  sample({ id: 'd1', no: 3, space: '거실', status: 'open', note: '창가 벽지 들뜸', pin: { x: 0.5, y: 0.5 } }),
  sample({ id: 'd2', no: 12, space: '주방/식당', status: 'doing', part: '가구', symptom: '작동 불량', note: '서랍 뻑뻑함', pin: null }),
  sample({ id: 'd3', no: 51, space: '주방/식당', status: 'done', part: '바닥', symptom: '긁힘', note: '[사전점검 51번] 마루 긁힘', pin: null }),
]

describe('defectFilters', () => {
  it('상태별·공간별 건수를 정확히 집계한다', () => {
    expect(statusCountsOf(defects)).toEqual({ open: 1, doing: 1, done: 1 })
    expect(roomCountsOf(defects)).toEqual({ 거실: 1, '주방/식당': 2 })
    expect(summarizeSpaces(defects)).toEqual([
      { space: '주방/식당', total: 2, open: 0, doing: 1, done: 1 },
      { space: '거실', total: 1, open: 1, doing: 0, done: 0 },
    ])
  })

  it('URL 쿼리에서 필터와 정렬을 읽고 조건대로 거른다', () => {
    const params = new URLSearchParams('space=%EC%A3%BC%EB%B0%A9%2F%EC%8B%9D%EB%8B%B9&pin=unplaced&q=%2351&sort=no')
    const filters = readResidentFilters(params, 'newest')
    expect(filters).toEqual({ status: 'all', space: '주방/식당', q: '#51', unplacedOnly: true, sort: 'no' })
    expect(filterAndSortDefects(defects, filters).map((d) => d.no)).toEqual([51])
  })

  it('최신순(내림차순)과 번호순(오름차순), 공간별 묶기를 올바르게 정렬한다', () => {
    const newest = filterAndSortDefects(defects, readResidentFilters(new URLSearchParams(), 'newest'))
    expect(newest.map((d) => d.no)).toEqual([51, 12, 3])
    const asc = filterAndSortDefects(defects, readResidentFilters(new URLSearchParams('sort=no'), 'newest'))
    expect(asc.map((d) => d.no)).toEqual([3, 12, 51])
    expect(groupBySpace(newest).map((g) => [g.space, g.defects.map((d) => d.no)])).toEqual([
      ['주방/식당', [51, 12]],
      ['거실', [3]],
    ])
  })

  it('toDefectInput은 pin만 변경해도 나머지 입력 필드를 그대로 유지한다', () => {
    const input = toDefectInput(defects[1], { pin: { x: 0.3, y: 0.7 } })
    expect(input).toMatchObject({ space: '주방/식당', part: '가구', symptom: '작동 불량', note: '서랍 뻑뻑함', pin: { x: 0.3, y: 0.7 } })
  })
})
