import type { Floorplan, Point, Status } from '../domain/types'

/** 우리 타입 글처럼 처리 상태가 없으면 status가 null이다. */
export type Pin = { id: string; no: number; status: Status | null; at: Point; label: string }

/** 저장한 위치는 기본 방향 기준이다. 반전 세대에서는 좌우만 뒤집는다. 두 번 하면 원래대로 돌아온다. */
export const flipX = (point: Point, mirrored: boolean): Point => (mirrored ? { x: 1 - point.x, y: point.y } : point)

export function roomAt(plan: Floorplan, point: Point): string | null {
  const x = point.x * plan.width
  const y = point.y * plan.height
  const room = plan.rooms.find(({ rects }) => rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1))
  return room?.name ?? null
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
