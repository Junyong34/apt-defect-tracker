import { defectTitle, isStatus } from '../../domain/format'
import type { DefectInput, DefectView, Status } from '../../domain/types'
import type { StatusFilterValue } from '../../components/StatusFilter'

export type DefectSort = 'newest' | 'no'
export type DefectViewMode = 'list' | 'grouped'

export type ResidentDefectFilters = {
  status: StatusFilterValue
  space: string | null
  q: string
  unplacedOnly: boolean
  sort: DefectSort
}

export type SpaceSummary = {
  space: string
  total: number
  open: number
  doing: number
  done: number
}

export function statusCountsOf(defects: readonly DefectView[]): Record<Status, number> {
  const counts: Record<Status, number> = { open: 0, doing: 0, done: 0 }
  for (const defect of defects) counts[defect.status] += 1
  return counts
}

export function readResidentFilters(params: URLSearchParams, defaultSort: DefectSort = 'newest'): ResidentDefectFilters {
  const rawStatus = params.get('status')
  const rawSort = params.get('sort')
  return {
    status: isStatus(rawStatus) ? rawStatus : 'all',
    space: params.get('space') || null,
    q: params.get('q') ?? '',
    unplacedOnly: params.get('pin') === 'unplaced',
    sort: rawSort === 'no' || rawSort === 'newest' ? rawSort : defaultSort,
  }
}

export function filterAndSortDefects(defects: readonly DefectView[], filters: ResidentDefectFilters): DefectView[] {
  const query = filters.q.trim().toLowerCase()
  const numericQuery = query.replace(/^#/, '')
  const matched = defects.filter((defect) => {
    if (filters.status !== 'all' && defect.status !== filters.status) return false
    if (filters.space && defect.space !== filters.space) return false
    if (filters.unplacedOnly && defect.pin !== null) return false
    if (query) {
      const haystack = `${defect.no} ${defect.no}번 ${defectTitle(defect)} ${defect.part} ${defect.symptom} ${defect.trade} ${defect.note} ${defect.placeDetail}`.toLowerCase()
      if (!haystack.includes(query) && String(defect.no) !== numericQuery) return false
    }
    return true
  })
  return matched.toSorted((a, b) => (filters.sort === 'no' ? a.no - b.no : b.no - a.no))
}

/** 공간별 하자 건수. 건수가 많은 공간부터, 같으면 가나다순으로 정렬한다. */
export function summarizeSpaces(defects: readonly DefectView[]): SpaceSummary[] {
  const map = new Map<string, SpaceSummary>()
  for (const defect of defects) {
    const entry = map.get(defect.space) ?? { space: defect.space, total: 0, open: 0, doing: 0, done: 0 }
    entry.total += 1
    entry[defect.status] += 1
    map.set(defect.space, entry)
  }
  return [...map.values()].toSorted((a, b) => b.total - a.total || a.space.localeCompare(b.space, 'ko'))
}

/** 도면 방 배지용 공간별 건수 맵 */
export function roomCountsOf(defects: readonly DefectView[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const defect of defects) counts[defect.space] = (counts[defect.space] ?? 0) + 1
  return counts
}

/** 공간별 묶어 보기용 그룹. 건수가 많은 공간부터 정렬하고, 그룹 안은 입력 순서를 유지한다. */
export function groupBySpace(defects: readonly DefectView[]): { space: string; defects: DefectView[] }[] {
  const map = new Map<string, DefectView[]>()
  for (const defect of defects) {
    const list = map.get(defect.space)
    if (list) list.push(defect)
    else map.set(defect.space, [defect])
  }
  return [...map.entries()]
    .map(([space, items]) => ({ space, defects: items }))
    .toSorted((a, b) => b.defects.length - a.defects.length || a.space.localeCompare(b.space, 'ko'))
}

/** 상세 수정 API에 넘길 입력 객체. pin만 바꾸는 빠른 배치에서 나머지 필드를 그대로 보존한다. */
export function toDefectInput(defect: DefectView, changes: Partial<DefectInput> = {}): DefectInput {
  return {
    space: defect.space,
    placeDetail: defect.placeDetail,
    part: defect.part,
    partDetail: defect.partDetail,
    symptom: defect.symptom,
    symptomDetail: defect.symptomDetail,
    trade: defect.trade,
    note: defect.note,
    foundOn: defect.foundOn,
    pin: defect.pin,
    photos: defect.photos,
    ...changes,
  }
}
