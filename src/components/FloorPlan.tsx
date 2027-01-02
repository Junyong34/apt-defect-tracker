import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Icon } from '@astryxdesign/core/Icon'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import type { Floorplan, Point, Status } from '../domain/types'
import { StatusLabel } from './labels'
import { Photo } from './Photo'
import { clusterPins, flipX, mirrorBox, overlappingPins, roomCenter, spreadPins, zoomBox, zoomedBox, type Pin } from './plan'
import { StatusShape } from './StatusMark'

export type OverlapMode = 'none' | 'cluster' | 'spread'

type Props = {
  plan: Floorplan
  mirrored: boolean
  pins?: Pin[]
  /** 등록·수정 화면에서 이미 표시된 다른 하자를 흐린 점으로 참고 표시할 때 넘긴다. */
  referencePins?: Pin[]
  /** 확정 전이거나 미세 조정 중인 임시 위치 핀. 드래그와 방향키로 옮길 수 있다. */
  draftPin?: Point | null
  draftPinLabel?: string
  /** 기존 핀을 옮기는 중일 때 원래 위치를 흐린 점선 원으로 표시한다. */
  previousPin?: Point | null
  selectedPinId?: string | null
  selectedRoom?: string
  /** 선택한 방으로 확대한다. */
  isZoomed?: boolean
  /** 개별 번호 대신 방별 하자 건수를 배지로 표시할 때 넘긴다. */
  roomCounts?: Record<string, number>
  /** 방 영역이나 방별 건수 배지를 눌렀을 때 실행한다. */
  onRoomClick?: (roomName: string) => void
  onPick?: (point: Point) => void
  onPinClick?: (id: string) => void
  /** 겹친 핀 표시 방식: 'cluster'(건수 배지 묶음), 'spread'(인쇄용 분산+지시선), 'none'(그대로) */
  overlapMode?: OverlapMode
  /** 확대·축소 버튼과 드래그 이동을 함께 제공할지 */
  hasZoomControls?: boolean
  label: string
  pinSize?: number
}

const ZOOM_STEPS = [1, 1.5, 2.25, 3] as const
const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1]
const DRAG_THRESHOLD_PX = 8

const clusterFillOf = (pins: readonly Pin[]): string => {
  const statuses = new Set<Status | null>(pins.map((p) => p.status))
  if (statuses.has('open')) return 'var(--color-error)'
  if (statuses.has('doing')) return 'var(--color-data-orange-4)'
  if (statuses.has('done')) return 'var(--color-data-shamrock-4)'
  return 'var(--color-accent)'
}

type CandidateState = { pins: Pin[]; center: Point } | null

export function FloorPlan({
  plan,
  mirrored,
  pins = [],
  referencePins = [],
  draftPin = null,
  draftPinLabel = '선택한 하자 위치',
  previousPin = null,
  selectedPinId,
  selectedRoom,
  isZoomed,
  roomCounts,
  onRoomClick,
  onPick,
  onPinClick,
  overlapMode = 'none',
  hasZoomControls = false,
  label,
  pinSize = 13,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [renderedWidth, setRenderedWidth] = useState(600)
  const [candidates, setCandidates] = useState<CandidateState>(null)
  const [isDraggingPin, setIsDraggingPin] = useState(false)

  // 외부 보기 범위(방 확대·반전·도면 변경)가 바뀌면 내부 확대·이동을 자동으로 초기화한다.
  const viewKey = `${plan.type}:${mirrored}:${Boolean(isZoomed)}:${selectedRoom ?? ''}`
  const [view, setView] = useState<{ key: string; zoom: number; pan: Point }>({ key: viewKey, zoom: 1, pan: { x: 0, y: 0 } })
  const zoom = view.key === viewKey ? view.zoom : 1
  const pan = view.key === viewKey ? view.pan : { x: 0, y: 0 }
  const setZoomPan = (nextZoom: number, nextPan: Point) => setView({ key: viewKey, zoom: nextZoom, pan: nextPan })

  const activePointersRef = useRef<Map<number, Point>>(new Map())
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null)
  const panStartRef = useRef<{ clientX: number; clientY: number; pan: Point } | null>(null)
  const didDragRef = useRef(false)
  const draggingPinPointerRef = useRef<number | null>(null)

  useEffect(() => {
    const svg = ref.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setRenderedWidth(entry.contentRect.width)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])

  const baseBox = mirrorBox(isZoomed && selectedRoom ? zoomBox(plan, selectedRoom) : plan.view, plan, mirrored)
  const box = hasZoomControls ? zoomedBox(baseBox, zoom, pan) : baseBox
  // 확대하거나 화면이 좁아도 표시 크기는 화면 픽셀 기준으로 같게 둔다.
  const unit = box[2] / renderedWidth
  const radius = pinSize * unit
  const image = mirrored ? plan.mirroredImage : plan.image
  const hasRoomCounts = Boolean(roomCounts && Object.values(roomCounts).some((count) => count > 0))
  const showsRoomBadges = hasRoomCounts && pins.length === 0
  // 작은 미리보기에서 8px 미만으로 줄어드는 예시 방 이름은 숨기고 번호와 상태를 우선한다.
  const showsRoomText = !image && (pins.length === 0 || 13 / unit >= 8)
  const roomClickable = Boolean(onRoomClick && !onPick)

  const pointFromClient = (clientX: number, clientY: number): Point | null => {
    const matrix = ref.current?.getScreenCTM()
    if (!matrix) return null
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
    if (x < 0 || y < 0 || x > plan.width || y > plan.height) return null
    return flipX({ x: x / plan.width, y: y / plan.height }, mirrored)
  }

  const clampedPointFromClient = (clientX: number, clientY: number): Point | null => {
    const matrix = ref.current?.getScreenCTM()
    if (!matrix) return null
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
    const cx = Math.min(Math.max(x, 0), plan.width)
    const cy = Math.min(Math.max(y, 0), plan.height)
    return flipX({ x: cx / plan.width, y: cy / plan.height }, mirrored)
  }

  const zoomByStep = (direction: 1 | -1) => {
    const index = ZOOM_STEPS.findIndex((step) => step >= zoom - 0.01)
    const currentIndex = index === -1 ? ZOOM_STEPS.length - 1 : index
    const nextIndex = Math.min(Math.max(currentIndex + direction, 0), ZOOM_STEPS.length - 1)
    const nextZoom = ZOOM_STEPS[nextIndex]
    setZoomPan(nextZoom, nextZoom <= 1 ? { x: 0, y: 0 } : pan)
  }

  const zoomToPoint = (targetAt: Point, targetZoom = Math.min(MAX_ZOOM, Math.max(zoom * 1.6, 2.25))) => {
    const at = flipX(targetAt, mirrored)
    const targetX = at.x * plan.width
    const targetY = at.y * plan.height
    const baseCenterX = baseBox[0] + baseBox[2] / 2
    const baseCenterY = baseBox[1] + baseBox[3] / 2
    setZoomPan(targetZoom, { x: targetX - baseCenterX, y: targetY - baseCenterY })
  }

  const handleSvgPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (draggingPinPointerRef.current !== null) return
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (activePointersRef.current.size === 2 && hasZoomControls) {
      const [first, second] = [...activePointersRef.current.values()]
      pinchStartRef.current = { dist: Math.hypot(second.x - first.x, second.y - first.y), zoom }
      panStartRef.current = null
      didDragRef.current = true
      return
    }
    if (activePointersRef.current.size === 1) {
      didDragRef.current = false
      panStartRef.current = { clientX: event.clientX, clientY: event.clientY, pan }
    }
  }

  const handleSvgPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (draggingPinPointerRef.current !== null) return
    if (!activePointersRef.current.has(event.pointerId)) return
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (activePointersRef.current.size === 2 && pinchStartRef.current && hasZoomControls) {
      const [first, second] = [...activePointersRef.current.values()]
      const dist = Math.hypot(second.x - first.x, second.y - first.y)
      if (pinchStartRef.current.dist > 10) {
        const nextZoom = Math.min(Math.max(pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist), 1), MAX_ZOOM)
        setZoomPan(nextZoom, nextZoom <= 1 ? { x: 0, y: 0 } : pan)
      }
      return
    }

    const start = panStartRef.current
    if (!start) return
    const dx = event.clientX - start.clientX
    const dy = event.clientY - start.clientY
    if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      didDragRef.current = true
      if (hasZoomControls && zoom > 1) {
        const nextPan = { x: start.pan.x - dx * unit, y: start.pan.y - dy * unit }
        // zoomedBox가 경계 안으로 보정한 실제 중심 오프셋을 유지해 가장자리에서 밀리지 않게 한다.
        const clamped = zoomedBox(baseBox, zoom, nextPan)
        setZoomPan(zoom, {
          x: clamped[0] + clamped[2] / 2 - (baseBox[0] + baseBox[2] / 2),
          y: clamped[1] + clamped[3] / 2 - (baseBox[1] + baseBox[3] / 2),
        })
      }
    }
  }

  const handleSvgPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(event.pointerId)
    if (activePointersRef.current.size < 2) pinchStartRef.current = null
    if (activePointersRef.current.size === 0) panStartRef.current = null
    if (event.type === 'pointercancel') didDragRef.current = false
  }

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false
      return
    }
    if (!onPick) return
    const point = pointFromClient(event.clientX, event.clientY)
    if (point) onPick(point)
  }

  const handleDraftPinPointerDown = (event: PointerEvent<SVGGElement>) => {
    if (!onPick) return
    event.stopPropagation()
    draggingPinPointerRef.current = event.pointerId
    didDragRef.current = true
    setIsDraggingPin(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handleDraftPinPointerMove = (event: PointerEvent<SVGGElement>) => {
    if (draggingPinPointerRef.current !== event.pointerId || !onPick) return
    event.stopPropagation()
    const point = clampedPointFromClient(event.clientX, event.clientY)
    if (point) onPick(point)
  }

  const handleDraftPinPointerEnd = (event: PointerEvent<SVGGElement>) => {
    if (draggingPinPointerRef.current !== event.pointerId) return
    event.stopPropagation()
    draggingPinPointerRef.current = null
    setIsDraggingPin(false)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    }
  }

  const handleDraftPinKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (!onPick || !draftPin) return
    const step = event.shiftKey ? 0.03 : 0.01
    const signX = mirrored ? -1 : 1
    let dx = 0
    let dy = 0
    if (event.key === 'ArrowLeft') dx = -step * signX
    else if (event.key === 'ArrowRight') dx = step * signX
    else if (event.key === 'ArrowUp') dy = -step
    else if (event.key === 'ArrowDown') dy = step
    else return
    event.preventDefault()
    onPick({
      x: Math.min(Math.max(draftPin.x + dx, 0), 1),
      y: Math.min(Math.max(draftPin.y + dy, 0), 1),
    })
  }

  const choosePin = (pin: Pin) => {
    if (!onPinClick) return
    const nearby = overlappingPins(pins, pin.id, plan, box, mirrored, renderedWidth)
    if (nearby.length > 1) {
      setCandidates({ pins: nearby, center: pin.at })
      return
    }
    onPinClick(pin.id)
  }

  const renderSinglePin = (pin: Pin, displayX: number, displayY: number) => {
    const isSelected = pin.id === selectedPinId
    const r = isSelected ? radius * 1.25 : radius
    const activate = () => choosePin(pin)
    const interactive = onPinClick && {
      role: 'button' as const,
      tabIndex: 0,
      'aria-label': pin.label,
      className: 'floorplan-pin',
      style: { cursor: 'pointer' },
      onClick: (event: MouseEvent) => {
        event.stopPropagation()
        if (didDragRef.current) {
          didDragRef.current = false
          return
        }
        activate()
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        activate()
      },
    }
    return (
      <g key={pin.id} transform={`translate(${displayX} ${displayY})`} {...interactive}>
        {onPinClick && <circle r={Math.max(r, 20 * unit)} fill="transparent" />}
        {isSelected && <circle r={r + 5 * unit} fill="none" stroke="var(--color-accent)" strokeWidth={3 * unit} />}
        <StatusShape status={pin.status} r={r} stroke="var(--color-on-dark)" strokeWidth={2 * unit} />
        <text textAnchor="middle" dy="0.36em" fontSize={r * 1.1} fontWeight={700} fill="var(--color-on-dark)">
          {pin.no > 0 ? pin.no : ''}
        </text>
      </g>
    )
  }

  const clusters = overlapMode === 'cluster' ? clusterPins(pins, plan, box, mirrored, renderedWidth, Math.max(pinSize * 2.1, 26)) : null
  const spread = overlapMode === 'spread' ? spreadPins(pins, plan, box, mirrored, renderedWidth, Math.max(pinSize * 2.2, 26)) : null
  const draftScreen = draftPin ? flipX(draftPin, mirrored) : null
  const previousScreen = previousPin ? flipX(previousPin, mirrored) : null

  return (
    <VStack gap={0}>
      {hasZoomControls && (
        <HStack
          gap={2}
          vAlign="center"
          hAlign="between"
          paddingInline={3}
          paddingBlock={2}
          style={{ borderBlockEnd: '1px solid var(--color-border)' }}
        >
          <Text type="supporting" color="primary" hasTabularNumbers>
            {zoom > 1 ? `확대 ${Math.round(zoom * 100)}% · 끌어서 이동` : '확대 100%'}
          </Text>
          <HStack gap={1} vAlign="center">
            <Button
              label="도면 축소"
              size="md"
              variant="ghost"
              isIconOnly
              icon={<Icon icon={ZoomOut} size="sm" />}
              isDisabled={zoom <= 1}
              onClick={() => zoomByStep(-1)}
            />
            <Button
              label="도면 확대"
              size="md"
              variant="ghost"
              isIconOnly
              icon={<Icon icon={ZoomIn} size="sm" />}
              isDisabled={zoom >= MAX_ZOOM}
              onClick={() => zoomByStep(1)}
            />
            {zoom > 1 && (
              <Button
                label="원래 크기"
                size="md"
                variant="ghost"
                icon={<Icon icon={RotateCcw} size="sm" />}
                onClick={() => setZoomPan(1, { x: 0, y: 0 })}
              />
            )}
          </HStack>
        </HStack>
      )}
      <svg
        ref={ref}
        viewBox={box.join(' ')}
        role="group"
        aria-label={label}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerEnd}
        onPointerCancel={handleSvgPointerEnd}
        onClick={pick}
        style={{
          display: 'block',
          width: '100%',
          aspectRatio: `${plan.view[2]} / ${plan.view[3]}`,
          background: 'var(--color-background-surface)',
          cursor: isDraggingPin ? 'grabbing' : onPick ? 'crosshair' : hasZoomControls && zoom > 1 ? 'grab' : undefined,
          touchAction: hasZoomControls && zoom > 1 ? 'none' : 'pan-y',
        }}
      >
        {image && <image href={image} width={plan.width} height={plan.height} />}
        {plan.rooms.map((room) => {
          const isSelected = room.name === selectedRoom
          return (
            <g
              key={room.name}
              className={roomClickable ? 'floorplan-room' : undefined}
              onClick={
                roomClickable
                  ? (event: MouseEvent) => {
                      event.stopPropagation()
                      if (didDragRef.current) {
                        didDragRef.current = false
                        return
                      }
                      onRoomClick?.(room.name)
                    }
                  : undefined
              }
              style={roomClickable ? { cursor: 'pointer' } : undefined}
            >
              {room.rects.map((rect, rectIndex) => {
                const [x, y, width, height] = mirrorBox([rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]], plan, mirrored)
                return (
                  <Fragment key={rect.join()}>
                    <rect
                      x={x}
                      y={y}
                      width={width}
                      height={height}
                      fill={isSelected ? 'var(--color-accent)' : 'transparent'}
                      fillOpacity={isSelected ? 0.16 : 1}
                      stroke={isSelected ? 'var(--color-accent)' : image ? 'none' : 'var(--color-border-emphasized)'}
                      strokeWidth={isSelected ? 2.5 * unit : 2}
                    />
                    {showsRoomText && rectIndex === 0 && (
                      <text x={x + width / 2} y={y + height / 2} fontSize={13} textAnchor="middle" fill="var(--color-text-secondary)">
                        {room.name}
                      </text>
                    )}
                  </Fragment>
                )
              })}
            </g>
          )
        })}

        {/* 등록·수정 시 이미 찍힌 다른 하자를 흐리게 참고 표시한다. */}
        {referencePins.map((pin) => {
          const at = flipX(pin.at, mirrored)
          const refRadius = Math.max(5, pinSize * 0.55) * unit
          return (
            <g key={`ref-${pin.id}`} transform={`translate(${at.x * plan.width} ${at.y * plan.height})`} style={{ pointerEvents: 'none' }} opacity={0.45}>
              <StatusShape status={pin.status} r={refRadius} stroke="var(--color-on-dark)" strokeWidth={1.5 * unit} />
            </g>
          )
        })}

        {/* 방별 하자 건수 배지 (홈 밀집 모드) */}
        {showsRoomBadges &&
          plan.rooms.map((room) => {
            const count = roomCounts?.[room.name] ?? 0
            if (count <= 0) return null
            const center = roomCenter(room, plan, mirrored)
            if (!center) return null
            const badgeRadius = Math.max(pinSize + 2, 14) * unit
            const activate = () => onRoomClick?.(room.name)
            const interactive = onRoomClick
              ? {
                  role: 'button' as const,
                  tabIndex: 0,
                  'aria-label': `${room.name} 하자 ${count}건 보기`,
                  className: 'floorplan-pin',
                  style: { cursor: 'pointer' },
                  onClick: (event: MouseEvent) => {
                    event.stopPropagation()
                    if (didDragRef.current) {
                      didDragRef.current = false
                      return
                    }
                    activate()
                  },
                  onKeyDown: (event: KeyboardEvent) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    activate()
                  },
                }
              : {}
            return (
              <g key={`count-${room.name}`} transform={`translate(${center.x} ${center.y})`} {...interactive}>
                {onRoomClick && <circle r={Math.max(badgeRadius, 22 * unit)} fill="transparent" />}
                <circle r={badgeRadius} fill="var(--color-accent)" stroke="var(--color-on-dark)" strokeWidth={2 * unit} />
                <text textAnchor="middle" dy="0.36em" fontSize={badgeRadius * 0.95} fontWeight={700} fill="var(--color-on-dark)">
                  {count}
                </text>
              </g>
            )
          })}

        {/* 핀 표시: cluster / spread / none */}
        {clusters
          ? clusters.map((cluster) => {
              if (cluster.pins.length === 1) {
                const pin = cluster.pins[0]
                const at = flipX(pin.at, mirrored)
                return renderSinglePin(pin, at.x * plan.width, at.y * plan.height)
              }
              const at = flipX(cluster.at, mirrored)
              const count = cluster.pins.length
              const text = `${count}건`
              const pillW = (text.length >= 4 ? 44 : 36) * unit
              const pillH = 24 * unit
              const fill = clusterFillOf(cluster.pins)
              const hasSelected = Boolean(selectedPinId && cluster.pins.some((p) => p.id === selectedPinId))
              const openCluster = () => setCandidates({ pins: cluster.pins, center: cluster.at })
              const interactive = onPinClick && {
                role: 'button' as const,
                tabIndex: 0,
                'aria-label': `가까운 하자 ${count}건 (${cluster.pins.map((p) => `${p.no}번`).join(', ')})`,
                className: 'floorplan-pin',
                style: { cursor: 'pointer' },
                onClick: (event: MouseEvent) => {
                  event.stopPropagation()
                  if (didDragRef.current) {
                    didDragRef.current = false
                    return
                  }
                  openCluster()
                },
                onKeyDown: (event: KeyboardEvent) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  openCluster()
                },
              }
              return (
                <g key={cluster.id} transform={`translate(${at.x * plan.width} ${at.y * plan.height})`} {...interactive}>
                  {onPinClick && <circle r={Math.max(pillW / 2, 22 * unit)} fill="transparent" />}
                  {/* 겹친 카드 느낌의 뒤쪽 배지로 개별 번호가 아닌 묶음임을 드러낸다. */}
                  <rect
                    x={-pillW / 2 + 2.5 * unit}
                    y={-pillH / 2 - 2.5 * unit}
                    width={pillW}
                    height={pillH}
                    rx={pillH / 2}
                    fill={fill}
                    opacity={0.35}
                  />
                  {hasSelected && (
                    <rect
                      x={-pillW / 2 - 4 * unit}
                      y={-pillH / 2 - 4 * unit}
                      width={pillW + 8 * unit}
                      height={pillH + 8 * unit}
                      rx={(pillH + 8 * unit) / 2}
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth={3 * unit}
                    />
                  )}
                  <rect
                    x={-pillW / 2}
                    y={-pillH / 2}
                    width={pillW}
                    height={pillH}
                    rx={pillH / 2}
                    fill={fill}
                    stroke="var(--color-on-dark)"
                    strokeWidth={2 * unit}
                  />
                  <text textAnchor="middle" dy="0.36em" fontSize={12 * unit} fontWeight={700} fill="var(--color-on-dark)">
                    {text}
                  </text>
                </g>
              )
            })
          : spread
            ? (
                <>
                  {spread.map(
                    (item) =>
                      item.isDisplaced && (
                        <g key={`leader-${item.pin.id}`} style={{ pointerEvents: 'none' }}>
                          <line
                            x1={item.origin.x}
                            y1={item.origin.y}
                            x2={item.display.x}
                            y2={item.display.y}
                            stroke="var(--color-text-secondary)"
                            strokeWidth={1.4 * unit}
                            strokeDasharray={`${2.5 * unit} ${2 * unit}`}
                          />
                          <circle
                            cx={item.origin.x}
                            cy={item.origin.y}
                            r={3 * unit}
                            fill="var(--color-text-primary)"
                            stroke="var(--color-on-dark)"
                            strokeWidth={1 * unit}
                          />
                        </g>
                      ),
                  )}
                  {spread.map((item) => renderSinglePin(item.pin, item.display.x, item.display.y))}
                </>
              )
            : pins.map((pin) => {
                const at = flipX(pin.at, mirrored)
                return renderSinglePin(pin, at.x * plan.width, at.y * plan.height)
              })}

        {/* 위치를 옮기는 중일 때 원래 위치를 흐리게 보여준다. */}
        {previousScreen && (
          <g transform={`translate(${previousScreen.x * plan.width} ${previousScreen.y * plan.height})`} style={{ pointerEvents: 'none' }} opacity={0.55}>
            <circle r={radius} fill="none" stroke="var(--color-text-secondary)" strokeWidth={2 * unit} strokeDasharray={`${3 * unit} ${2 * unit}`} />
          </g>
        )}

        {/* 임시 위치 핀: 드래그하거나 방향키로 미세 조정한다. */}
        {draftScreen && (
          <g
            transform={`translate(${draftScreen.x * plan.width} ${draftScreen.y * plan.height})`}
            role={onPick ? 'button' : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-label={onPick ? `${draftPinLabel} (끌거나 방향키로 미세 조정)` : draftPinLabel}
            className={onPick ? 'floorplan-pin' : undefined}
            style={{ cursor: onPick ? (isDraggingPin ? 'grabbing' : 'grab') : undefined, touchAction: 'none' }}
            onPointerDown={handleDraftPinPointerDown}
            onPointerMove={handleDraftPinPointerMove}
            onPointerUp={handleDraftPinPointerEnd}
            onPointerCancel={handleDraftPinPointerEnd}
            onClick={(event) => {
              event.stopPropagation()
              didDragRef.current = false
            }}
            onKeyDown={handleDraftPinKeyDown}
          >
            <circle r={Math.max(radius + 8 * unit, 24 * unit)} fill="transparent" />
            <circle
              r={radius + (isDraggingPin ? 10 : 6) * unit}
              fill="var(--color-accent)"
              fillOpacity={isDraggingPin ? 0.22 : 0.14}
              stroke="var(--color-accent)"
              strokeWidth={1.8 * unit}
              strokeDasharray={`${3 * unit} ${2.5 * unit}`}
            />
            {/* 손가락이나 커서가 중심을 가려도 정확한 지점을 확인할 수 있게 십자선을 표시한다. */}
            <line x1={-(radius + 10 * unit)} y1={0} x2={-(radius + 2 * unit)} y2={0} stroke="var(--color-accent)" strokeWidth={1.8 * unit} />
            <line x1={radius + 2 * unit} y1={0} x2={radius + 10 * unit} y2={0} stroke="var(--color-accent)" strokeWidth={1.8 * unit} />
            <line x1={0} y1={-(radius + 10 * unit)} x2={0} y2={-(radius + 2 * unit)} stroke="var(--color-accent)" strokeWidth={1.8 * unit} />
            <line x1={0} y1={radius + 2 * unit} x2={0} y2={radius + 10 * unit} stroke="var(--color-accent)" strokeWidth={1.8 * unit} />
            <circle r={radius} fill="var(--color-accent)" stroke="var(--color-on-dark)" strokeWidth={2.5 * unit} />
            <circle r={radius * 0.34} fill="var(--color-on-dark)" />
          </g>
        )}
      </svg>
      {candidates && candidates.pins.length > 1 && (
        <Dialog isOpen onOpenChange={() => setCandidates(null)} width={420}>
          <Layout
            header={<DialogHeader title="가까운 하자 고르기" subtitle="가까이 있는 번호 중 볼 하자를 선택하세요." onOpenChange={() => setCandidates(null)} />}
            content={
              <LayoutContent style={{ overscrollBehavior: 'contain' }}>
                <List hasDividers edge="flush" className="row-list">
                  {candidates.pins.map((candidate) => (
                    <ListItem
                      key={candidate.id}
                      align={candidate.photo || candidate.description ? 'start' : 'center'}
                      startContent={
                        candidate.photo && (
                          <VStack width={56}>
                            <Photo photo={candidate.photo} alt="" isLazy />
                          </VStack>
                        )
                      }
                      label={candidate.label.split(', ')[0]}
                      description={
                        candidate.description ? (
                          <Text type="supporting" color="secondary" maxLines={2} hasTruncateTooltip={false}>
                            {candidate.description}
                          </Text>
                        ) : undefined
                      }
                      endContent={candidate.status ? <StatusLabel status={candidate.status} isDecorative /> : undefined}
                      onClick={() => {
                        setCandidates(null)
                        onPinClick?.(candidate.id)
                      }}
                    />
                  ))}
                </List>
              </LayoutContent>
            }
            footer={
              hasZoomControls && zoom < MAX_ZOOM ? (
                <LayoutFooter>
                  <HStack hAlign="end">
                    <Button
                      label="이 위치 확대해서 보기"
                      size="sm"
                      icon={<Icon icon={ZoomIn} size="sm" />}
                      onClick={() => {
                        const target = candidates.center
                        setCandidates(null)
                        zoomToPoint(target)
                      }}
                    />
                  </HStack>
                </LayoutFooter>
              ) : undefined
            }
          />
        </Dialog>
      )}
    </VStack>
  )
}
