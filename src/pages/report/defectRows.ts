import { shortDate, statusLabel } from '../../domain/format'
import type { DefectView } from '../../domain/types'

/** 종이에서 10.5pt. 11px(8.25pt)는 출력하면 읽기 어려웠다. */
export const ROW_FONT_SIZE = 14
export const ROW_LINE_HEIGHT = 20
export const CELL_PADDING = 4
/** 한 쪽에서 표의 본문이 쓸 수 있는 높이. 쪽 머리, 제목, 표 머리를 빼고 조금 남겼다. */
export const ROWS_HEIGHT = 900
const NOTE_LENGTH = 40

/** 칸 하나에 두 항목을 위아래로 쌓아 글자를 키울 폭을 만든다. 머리와 본문의 순서가 같다. */
export type Column = { heads: string[]; width: number; cells: (d: DefectView) => string[] }

export const nameOf = (d: DefectView) => (d.unit ? `${d.unit.dong}-${d.unit.ho}` : '공용부')
export const placeOf = (d: DefectView) => (d.placeDetail ? `${d.space} (${d.placeDetail})` : d.space)
const dateOf = (date: string | null) => (date ? shortDate(date.slice(2)) : '-')
const noteOf = (note: string) => (note.length > NOTE_LENGTH ? `${note.slice(0, NOTE_LENGTH)}…` : note)

/** 너비의 합은 여백을 뺀 종이 폭 714px이다. */
export const columnsOf = (showUnit: boolean): Column[] => [
  showUnit
    ? { heads: ['번호', '동·호수'], width: 76, cells: (d) => [String(d.no), nameOf(d)] }
    : { heads: ['번호'], width: 44, cells: (d) => [String(d.no)] },
  { heads: ['공간', '부위'], width: 92, cells: (d) => [placeOf(d), d.part] },
  { heads: ['증상', '공종'], width: 92, cells: (d) => [d.symptom, d.trade || '모름'] },
  { heads: ['내용'], width: showUnit ? 254 : 286, cells: (d) => [noteOf(d.note)] },
  { heads: ['상태'], width: 56, cells: (d) => [statusLabel[d.status]] },
  { heads: ['발견일', '등록일'], width: 72, cells: (d) => [dateOf(d.foundOn), dateOf(d.createdOn)] },
  { heads: ['수정일', '완료일'], width: 72, cells: (d) => [dateOf(d.updatedOn), dateOf(d.doneOn)] },
]

/** 실제 글꼴보다 조금 넓게 잡는다. 모자라게 세면 아래 줄이 종이 밖으로 잘린다. */
function charWidth(char: string): number {
  if (/[ .,·()[\]-]/.test(char)) return 0.4
  if (/[a-z0-9]/.test(char)) return 0.62
  return char < '\u0080' ? 0.95 : 0.9
}
const widthOf = (text: string) => [...text].reduce((sum, char) => sum + charWidth(char), 0) * ROW_FONT_SIZE

/** 낱말 단위로 줄을 바꾸고, 칸보다 긴 낱말만 중간에서 끊는 화면 규칙(keep-all)을 따라 센다. */
export function lineCount(text: string, width: number): number {
  let lines = 1
  let used = 0
  for (const word of text.split(/\s+/)) {
    const size = widthOf(word)
    const gap = used > 0 ? widthOf(' ') : 0
    if (used + gap + size <= width) {
      used += gap + size
      continue
    }
    if (used > 0) lines += 1
    // 긴 낱말은 줄 끝마다 한 글자만큼 비므로 그만큼 좁게 나눈다.
    const pieces = size <= width ? 1 : Math.ceil(size / (width - ROW_FONT_SIZE))
    lines += pieces - 1
    used = pieces === 1 ? size : width
  }
  return lines
}

export function rowHeight(defect: DefectView, columns: Column[]): number {
  const lines = columns.map(({ cells, width }) => cells(defect).reduce((sum, text) => sum + lineCount(text, width - CELL_PADDING * 2), 0))
  return Math.max(...lines) * ROW_LINE_HEIGHT + CELL_PADDING * 2 + 1
}

/** 줄 수가 아니라 높이로 쪽을 나눠, 내용이 길어 여러 줄이 되어도 잘리지 않게 한다. */
export function paginateRows(defects: DefectView[], showUnit: boolean): DefectView[][] {
  const columns = columnsOf(showUnit)
  const pages: DefectView[][] = []
  let left = 0
  for (const defect of defects) {
    const height = rowHeight(defect, columns)
    if (pages.length === 0 || height > left) {
      pages.push([])
      left = ROWS_HEIGHT
    }
    pages[pages.length - 1].push(defect)
    left -= height
  }
  return pages
}
