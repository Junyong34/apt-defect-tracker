import { shortDate } from '../../domain/format'
import type { DefectView } from '../../domain/types'

/** 종이에서 12pt, 10.5pt, 9.75pt. 공간과 하자 이름을 먼저 읽고 설명, 날짜 순으로 읽게 한다. */
export const FONT = { title: 16, note: 14, meta: 13 }
export const LINE = { title: 22, note: 20, meta: 20 }
export const CELL_PADDING = { block: 6, inline: 4 }
/** 너비의 합은 여백을 뺀 종이 폭 714px이다. */
export const COLUMN = { no: 52, space: 104, defect: 306, status: 80, dates: 172 }
/** 한 쪽에서 표의 본문이 쓸 수 있는 높이. 쪽 머리, 제목, 표 머리를 빼고 조금 남겼다. */
export const ROWS_HEIGHT = 912
const NOTE_LENGTH = 40

export const nameOf = (d: DefectView) => (d.unit ? `${d.unit.dong}-${d.unit.ho}` : '공용부')
export const placeOf = (d: DefectView) => (d.placeDetail ? `${d.space} (${d.placeDetail})` : d.space)
const dateOf = (date: string | null) => (date ? shortDate(date.slice(2)) : '-')
export const datesOf = (d: DefectView) => [
  `발견 ${dateOf(d.foundOn)} · 등록 ${dateOf(d.createdOn)}`,
  `수정 ${dateOf(d.updatedOn)} · 완료 ${dateOf(d.doneOn)}`,
]
export const titleOf = (d: DefectView) => `${d.part} ${d.symptom}`
export const noteOf = ({ note }: DefectView) => (note.length > NOTE_LENGTH ? `${note.slice(0, NOTE_LENGTH)}…` : note)
export const tradeOf = (d: DefectView) => `공종 ${d.trade || '모름'}`

/** 실제 글꼴보다 조금 넓게 잡는다. 모자라게 세면 아래 줄이 종이 밖으로 잘린다. */
function charWidth(char: string): number {
  if (/[ .,·()[\]-]/.test(char)) return 0.4
  if (/[a-z0-9]/.test(char)) return 0.62
  return char < '\u0080' ? 0.95 : 0.9
}
const widthOf = (text: string, size: number) => [...text].reduce((sum, char) => sum + charWidth(char), 0) * size

/** 낱말 단위로 줄을 바꾸고, 칸보다 긴 낱말만 중간에서 끊는 화면 규칙(keep-all)을 따라 센다. */
export function lineCount(text: string, width: number, fontSize: number): number {
  let lines = 1
  let used = 0
  for (const word of text.split(/\s+/)) {
    const size = widthOf(word, fontSize)
    const gap = used > 0 ? widthOf(' ', fontSize) : 0
    if (used + gap + size <= width) {
      used += gap + size
      continue
    }
    if (used > 0) lines += 1
    // 긴 낱말은 줄 끝마다 한 글자만큼 비므로 그만큼 좁게 나눈다.
    const pieces = size <= width ? 1 : Math.ceil(size / (width - fontSize))
    lines += pieces - 1
    used = pieces === 1 ? size : width
  }
  return lines
}

export function rowHeight(d: DefectView, showUnit: boolean): number {
  const height = (text: string, width: number, kind: keyof typeof FONT) => lineCount(text, width - CELL_PADDING.inline * 2, FONT[kind]) * LINE[kind]
  const space = height(placeOf(d), COLUMN.space, 'title') + (showUnit ? LINE.meta : 0)
  const defect = height(`${titleOf(d)}  ${tradeOf(d)}`, COLUMN.defect, 'title') + height(noteOf(d), COLUMN.defect, 'note')
  return Math.max(space, defect, LINE.meta * 2) + CELL_PADDING.block * 2 + 1
}

/** 줄 수가 아니라 높이로 쪽을 나눠, 내용이 길어 여러 줄이 되어도 잘리지 않게 한다. */
export function paginateRows(defects: DefectView[], showUnit: boolean): DefectView[][] {
  const pages: DefectView[][] = []
  let left = 0
  for (const defect of defects) {
    const height = rowHeight(defect, showUnit)
    if (pages.length === 0 || height > left) {
      pages.push([])
      left = ROWS_HEIGHT
    }
    pages[pages.length - 1].push(defect)
    left -= height
  }
  return pages
}
