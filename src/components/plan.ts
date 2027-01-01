import type { Floorplan, PhotoRef, Point, Room, Status } from '../domain/types'

/** 우리 타입 글처럼 처리 상태가 없으면 status가 null이다. */
export type Pin = {
  id: string
  no: number
  status: Status | null
  at: Point
  label: string
  /** 겹친 핀 선택 창에서 하자를 구분하기 위한 짧은 설명 */
  description?: string
  photo?: PhotoRef
}

/** 저장한 위치는 기본 방향 기준이다. 반전 세대에서는 좌우만 뒤집는다. 두 번 하면 원래대로 돌아온다. */
export const flipX = (point: Point, mirrored: boolean): Point => (mirrored ? { x: 1 - point.x, y: point.y } : point)

export function roomAt(plan: Floorplan, point: Point): string | null {
  const x = point.x * plan.width
  const y = point.y * plan.height
  const room = plan.rooms.find(({ rects }) => rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1))
  return room?.name ?? null
}

/** 방의 가장 넓은 사각형 중심 좌표(SVG 단위). ㄱ자 방에서도 배지가 방 바깥으로 나가지 않는다. */
export function roomCenter(room: Room, plan: Floorplan, mirrored: boolean): Point | null {
  if (room.rects.length === 0) return null
  const main = room.rects.reduce((best, rect) =>
    (rect[2] - rect[0]) * (rect[3] - rect[1]) > (best[2] - best[0]) * (best[3] - best[1]) ? rect : best,
  )
  const [x, y, width, height] = mirrorBox([main[0], main[1], main[2] - main[0], main[3] - main[1]], plan, mirrored)
  return { x: x + width / 2, y: y + height / 2 }
}

export type Box = [x: number, y: number, width: number, height: number]

export function mirrorBox([x, y, width, height]: Box, plan: Floorplan, mirrored: boolean): Box {
  return mirrored ? [plan.width - x - width, y, width, height] : [x, y, width, height]
}

/** 방 둘레에 여유를 두고 확대할 범위. 전체 도면과 가로세로 비율이 같아 화면이 출렁이지 않는다. */
export function zoomBox(plan: Floorplan, roomName: string): Box {
  const rects = plan.rooms.find((room) => room.name === roomName)?.rects
  if (!rects) return plan.view
  const x0 = Math.min(...rects.map((r) => r[0]))
  const y0 = Math.min(...rects.map((r) => r[1]))
  const x1 = Math.max(...rects.map((r) => r[2]))
  const y1 = Math.max(...rects.map((r) => r[3]))
  const [viewX, viewY, viewWidth, viewHeight] = plan.view
  const scale = Math.min(1, Math.max((x1 - x0) / viewWidth, (y1 - y0) / viewHeight) * 1.25)
  const width = viewWidth * scale
  const height = viewHeight * scale
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
  return [
    clamp((x0 + x1 - width) / 2, viewX, viewX + viewWidth - width),
    clamp((y0 + y1 - height) / 2, viewY, viewY + viewHeight - height),
    width,
    height,
  ]
}

/**
 * 화면 픽셀 좌표에서 선택한 핀과 터치 영역이 겹치는 핀들을 가까운 순으로 돌려준다.
 * 두 핀의 중심 거리가 지름(2 * hitRadiusPx) 미만이면 겹친 것으로 본다.
 */
export function overlappingPins(
  pins: readonly Pin[],
  targetId: string,
  plan: Floorplan,
  box: Box,
  mirrored: boolean,
  renderedWidth: number,
  hitRadiusPx = 20,
): Pin[] {
  const target = pins.find((pin) => pin.id === targetId)
  if (!target || renderedWidth <= 0 || box[2] <= 0) return target ? [target] : []
  const pxPerUnit = renderedWidth / box[2]
  const toScreen = (pin: Pin) => {
    const at = flipX(pin.at, mirrored)
    return { x: at.x * plan.width * pxPerUnit, y: at.y * plan.height * pxPerUnit }
  }
  const origin = toScreen(target)
  const limit = hitRadiusPx * 2
  return pins
    .map((pin) => {
      const point = toScreen(pin)
      return { pin, distance: pin.id === target.id ? 0 : Math.hypot(point.x - origin.x, point.y - origin.y) }
    })
    .filter(({ distance }) => distance < limit)
    .toSorted((a, b) => a.distance - b.distance || a.pin.no - b.pin.no)
    .map(({ pin }) => pin)
}
