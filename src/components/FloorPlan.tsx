import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Floorplan, Point } from '../domain/types'
import { StatusLabel } from './labels'
import { Photo } from './Photo'
import { flipX, mirrorBox, overlappingPins, roomCenter, zoomBox, type Pin } from './plan'
import { StatusShape } from './StatusMark'

type Props = {
  plan: Floorplan
  mirrored: boolean
  pins?: Pin[]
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
  label: string
  pinSize?: number
}

export function FloorPlan({
  plan,
  mirrored,
  pins = [],
  selectedPinId,
  selectedRoom,
  isZoomed,
  roomCounts,
  onRoomClick,
  onPick,
  onPinClick,
  label,
  pinSize = 13,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [renderedWidth, setRenderedWidth] = useState(600)
  const [candidates, setCandidates] = useState<Pin[]>([])

  useEffect(() => {
    const svg = ref.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setRenderedWidth(entry.contentRect.width)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])

  const box = mirrorBox(isZoomed && selectedRoom ? zoomBox(plan, selectedRoom) : plan.view, plan, mirrored)
  // 확대하거나 화면이 좁아도 표시 크기는 화면 픽셀 기준으로 같게 둔다.
  const unit = box[2] / renderedWidth
  const radius = pinSize * unit
  const image = mirrored ? plan.mirroredImage : plan.image
  const hasRoomCounts = Boolean(roomCounts && Object.values(roomCounts).some((count) => count > 0))
  const showsRoomBadges = hasRoomCounts && pins.length === 0
  // 작은 미리보기에서 8px 미만으로 줄어드는 예시 방 이름은 숨기고 번호와 상태를 우선한다.
  const showsRoomText = !image && (pins.length === 0 || 13 / unit >= 8)

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const matrix = ref.current?.getScreenCTM()
    if (!onPick || !matrix) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    const isInside = x >= 0 && y >= 0 && x <= plan.width && y <= plan.height
    if (isInside) onPick(flipX({ x: x / plan.width, y: y / plan.height }, mirrored))
  }

  const choosePin = (id: string) => {
    if (!onPinClick) return
    const nearby = overlappingPins(pins, id, plan, box, mirrored, renderedWidth)
    if (nearby.length > 1) {
      setCandidates(nearby)
      return
    }
    onPinClick(id)
  }

  const roomClickable = Boolean(onRoomClick && !onPick)

  return (
    <>
      <svg
        ref={ref}
        viewBox={box.join(' ')}
        role="group"
        aria-label={label}
        onClick={pick}
        style={{
          display: 'block',
          width: '100%',
          aspectRatio: `${plan.view[2]} / ${plan.view[3]}`,
          background: 'var(--color-background-surface)',
          cursor: onPick ? 'crosshair' : undefined,
          touchAction: 'manipulation',
        }}
      >
        {image && <image href={image} width={plan.width} height={plan.height} />}
        {plan.rooms.map((room) =>
          room.rects.map((rect, rectIndex) => {
            const [x, y, width, height] = mirrorBox([rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]], plan, mirrored)
            const isSelected = room.name === selectedRoom
            return (
              <g
                key={`${room.name}-${rect.join()}`}
                className={roomClickable ? 'floorplan-room' : undefined}
                onClick={
                  roomClickable
                    ? (event: MouseEvent) => {
                        event.stopPropagation()
                        onRoomClick?.(room.name)
                      }
                    : undefined
                }
                style={roomClickable ? { cursor: 'pointer' } : undefined}
              >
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
              </g>
            )
          }),
        )}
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
        {pins.map((pin) => {
          const at = flipX(pin.at, mirrored)
          const isSelected = pin.id === selectedPinId
          const r = isSelected ? radius * 1.25 : radius
          const activate = () => choosePin(pin.id)
          const interactive = onPinClick && {
            role: 'button',
            tabIndex: 0,
            'aria-label': pin.label,
            className: 'floorplan-pin',
            style: { cursor: 'pointer' },
            onClick: (event: MouseEvent) => {
              event.stopPropagation()
              activate()
            },
            onKeyDown: (event: KeyboardEvent) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              activate()
            },
          }
          return (
            <g key={pin.id} transform={`translate(${at.x * plan.width} ${at.y * plan.height})`} {...interactive}>
              {onPinClick && <circle r={Math.max(r, 20 * unit)} fill="transparent" />}
              {isSelected && <circle r={r + 5 * unit} fill="none" stroke="var(--color-accent)" strokeWidth={3 * unit} />}
              <StatusShape status={pin.status} r={r} stroke="var(--color-on-dark)" strokeWidth={2 * unit} />
              <text textAnchor="middle" dy="0.36em" fontSize={r * 1.1} fontWeight={700} fill="var(--color-on-dark)">
                {pin.no > 0 ? pin.no : ''}
              </text>
            </g>
          )
        })}
      </svg>
      {candidates.length > 1 && (
        <Dialog isOpen onOpenChange={() => setCandidates([])} width={420}>
          <Layout
            header={<DialogHeader title="가까운 하자 고르기" subtitle="가까이 있는 번호 중 볼 하자를 선택하세요." onOpenChange={() => setCandidates([])} />}
            content={
              <LayoutContent style={{ overscrollBehavior: 'contain' }}>
                <List hasDividers edge="flush">
                  {candidates.map((candidate) => (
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
                        setCandidates([])
                        onPinClick?.(candidate.id)
                      }}
                    />
                  ))}
                </List>
              </LayoutContent>
            }
          />
        </Dialog>
      )}
    </>
  )
}
