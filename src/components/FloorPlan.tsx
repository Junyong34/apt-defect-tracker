import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Floorplan, Point, Status } from '../domain/types'
import { flipX, mirrorBox, zoomBox, type Pin } from './plan'

type Props = {
  plan: Floorplan
  mirrored: boolean
  pins?: Pin[]
  selectedPinId?: string | null
  selectedRoom?: string
  /** 선택한 방으로 확대한다. */
  isZoomed?: boolean
  onPick?: (point: Point) => void
  onPinClick?: (id: string) => void
  label: string
  pinSize?: number
}

const pinColor: Record<Status, string> = {
  open: 'var(--color-error)',
  doing: 'var(--color-data-orange-4)',
  done: 'var(--color-data-shamrock-4)',
}

export function FloorPlan({ plan, mirrored, pins = [], selectedPinId, selectedRoom, isZoomed, onPick, onPinClick, label, pinSize = 13 }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [renderedWidth, setRenderedWidth] = useState(600)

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

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const matrix = ref.current?.getScreenCTM()
    if (!onPick || !matrix) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    const isInside = x >= 0 && y >= 0 && x <= plan.width && y <= plan.height
    if (isInside) onPick(flipX({ x: x / plan.width, y: y / plan.height }, mirrored))
  }

  return (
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
        room.rects.map((rect) => {
          const [x, y, width, height] = mirrorBox([rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]], plan, mirrored)
          const isSelected = room.name === selectedRoom
          return (
            <g key={`${room.name}-${rect.join()}`}>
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
              {!image && (
                <text x={x + width / 2} y={y + height / 2} fontSize={13} textAnchor="middle" fill="var(--color-text-secondary)">
                  {room.name}
                </text>
              )}
            </g>
          )
        }),
      )}
      {pins.map((pin) => {
        const at = flipX(pin.at, mirrored)
        const isSelected = pin.id === selectedPinId
        const r = isSelected ? radius * 1.25 : radius
        const activate = () => onPinClick?.(pin.id)
        const interactive = onPinClick && {
          role: 'button',
          tabIndex: 0,
          'aria-label': pin.label,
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
        const shape = { fill: pinColor[pin.status], stroke: '#fff', strokeWidth: 2 * unit }
        return (
          <g key={pin.id} transform={`translate(${at.x * plan.width} ${at.y * plan.height})`} {...interactive}>
            {onPinClick && <circle r={Math.max(r, 20 * unit)} fill="transparent" />}
            {isSelected && <circle r={r + 5 * unit} fill="none" stroke="var(--color-accent)" strokeWidth={3 * unit} />}
            {/* 흑백으로 인쇄해도 구분되도록 완료는 네모로 그린다. */}
            {pin.status === 'done' ? (
              <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.3} {...shape} />
            ) : (
              <circle r={r} {...shape} />
            )}
            <text textAnchor="middle" dy="0.36em" fontSize={r * 1.1} fontWeight={700} fill="#fff">
              {pin.no > 0 ? pin.no : ''}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
