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

export type PinCluster = {
  id: string
  /** 기본 방향 기준 정규화 좌표(0..1). */
  at: Point
  pins: Pin[]
}

export type SpreadPin = {
  pin: Pin
  /** 실제 저장된 SVG 좌표(반전 반영) */
  origin: Point
  /** 겹치지 않게 밀어 배치한 SVG 좌표(반전 반영) */
  display: Point
  isDisplaced: boolean
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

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
  return [
    clamp((x0 + x1 - width) / 2, viewX, viewX + viewWidth - width),
    clamp((y0 + y1 - height) / 2, viewY, viewY + viewHeight - height),
    width,
    height,
  ]
}

/** 기준 영역(baseBox) 안에서 배율(zoom >= 1)과 이동량(pan, SVG 단위)을 반영해 경계 안으로 맞춘 viewBox를 돌려준다. */
export function zoomedBox(baseBox: Box, zoom: number, pan: Point = { x: 0, y: 0 }): Box {
  const factor = Math.max(1, zoom)
  if (factor <= 1) return baseBox
  const [bx, by, bw, bh] = baseBox
  const width = bw / factor
  const height = bh / factor
  const centerX = bx + bw / 2 + pan.x
  const centerY = by + bh / 2 + pan.y
  return [
    clamp(centerX - width / 2, bx, bx + bw - width),
    clamp(centerY - height / 2, by, by + bh - height),
    width,
    height,
  ]
}

/**
 * 화면 픽셀 좌표에서 서로 시각적으로 겹치는 핀들을 묶어 클러스터 목록으로 돌려준다.
 * 겹치지 않는 핀은 pins.length === 1인 단일 클러스터로 유지된다.
 */
export function clusterPins(
  pins: readonly Pin[],
  plan: Floorplan,
  box: Box,
  mirrored: boolean,
  renderedWidth: number,
  distancePx = 26,
): PinCluster[] {
  if (pins.length === 0) return []
  const ordered = pins.toSorted((a, b) => a.no - b.no || a.id.localeCompare(b.id))
  if (renderedWidth <= 0 || box[2] <= 0 || distancePx <= 0) {
    return ordered.map((pin) => ({ id: pin.id, at: pin.at, pins: [pin] }))
  }
  const pxPerUnit = renderedWidth / box[2]
  const screenOf = (point: Point) => {
    const at = flipX(point, mirrored)
    return { x: at.x * plan.width * pxPerUnit, y: at.y * plan.height * pxPerUnit }
  }

  const visited = new Set<number>()
  const clusters: PinCluster[] = []
  const coords = ordered.map((pin) => screenOf(pin.at))

  for (let i = 0; i < ordered.length; i += 1) {
    if (visited.has(i)) continue
    const queue = [i]
    visited.add(i)
    const members: Pin[] = []
    while (queue.length > 0) {
      const current = queue.shift()!
      members.push(ordered[current])
      for (let j = 0; j < ordered.length; j += 1) {
        if (visited.has(j)) continue
        const d = Math.hypot(coords[j].x - coords[current].x, coords[j].y - coords[current].y)
        if (d < distancePx) {
          visited.add(j)
          queue.push(j)
        }
      }
    }
    members.sort((a, b) => a.no - b.no || a.id.localeCompare(b.id))
    const avgX = members.reduce((sum, pin) => sum + pin.at.x, 0) / members.length
    const avgY = members.reduce((sum, pin) => sum + pin.at.y, 0) / members.length
    clusters.push({
      id: members.length === 1 ? members[0].id : `cluster-${members.map((p) => p.id).join(',')}`,
      at: { x: avgX, y: avgY },
      pins: members,
    })
  }
  return clusters
}

/**
 * 저장된 실제 좌표는 유지한 채, 렌더링할 때만 겹치는 핀들을 바깥쪽으로 살짝 분산 배치한다.
 * 인쇄용 리포트처럼 확대나 클릭이 불가능한 화면에서 번호가 가리지 않게 한다.
 */
export function spreadPins(
  pins: readonly Pin[],
  plan: Floorplan,
  box: Box,
  mirrored: boolean,
  renderedWidth: number,
  minSpacingPx = 28,
): SpreadPin[] {
  if (pins.length === 0) return []
  const unit = renderedWidth > 0 && box[2] > 0 ? box[2] / renderedWidth : 1
  const minDist = minSpacingPx * unit
  const margin = (minSpacingPx / 2) * unit
  const [bx, by, bw, bh] = box
  const minX = bx + Math.min(margin, bw / 4)
  const maxX = bx + bw - Math.min(margin, bw / 4)
  const minY = by + Math.min(margin, bh / 4)
  const maxY = by + bh - Math.min(margin, bh / 4)

  const ordered = pins.toSorted((a, b) => a.no - b.no || a.id.localeCompare(b.id))
  const nodes = ordered.map((pin) => {
    const at = flipX(pin.at, mirrored)
    const origin = { x: at.x * plan.width, y: at.y * plan.height }
    return { pin, origin, x: origin.x, y: origin.y }
  })

  if (nodes.length > 1 && minDist > 0) {
    const GOLDEN_ANGLE = 2.399963229728653
    for (let iter = 0; iter < 24; iter += 1) {
      let moved = false
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const dist = Math.hypot(dx, dy)
          if (dist >= minDist) continue
          moved = true
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : ((i + j) * GOLDEN_ANGLE) % (Math.PI * 2)
          const push = (minDist - dist) / 2 + 0.01 * unit
          const ox = Math.cos(angle) * push
          const oy = Math.sin(angle) * push
          a.x = clamp(a.x - ox, minX, maxX)
          a.y = clamp(a.y - oy, minY, maxY)
          b.x = clamp(b.x + ox, minX, maxX)
          b.y = clamp(b.y + oy, minY, maxY)
        }
      }
      // 원래 위치에서 너무 멀어지지 않도록 약하게 당긴다.
      for (const node of nodes) {
        node.x = clamp(node.x + (node.origin.x - node.x) * 0.06, minX, maxX)
        node.y = clamp(node.y + (node.origin.y - node.y) * 0.06, minY, maxY)
      }
      if (!moved) break
    }
  }

  const threshold = 3 * unit
  return nodes.map((node) => ({
    pin: node.pin,
    origin: node.origin,
    display: { x: node.x, y: node.y },
    isDisplaced: Math.hypot(node.x - node.origin.x, node.y - node.origin.y) >= threshold,
  }))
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
