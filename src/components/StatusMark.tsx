import type { SVGProps } from 'react'
import { statusLabel } from '../domain/format'
import type { Status } from '../domain/types'

const statusColor: Record<Status, string> = {
  open: 'var(--color-error)',
  doing: 'var(--color-data-orange-4)',
  done: 'var(--color-data-shamrock-4)',
}

type ShapeProps = { status: Status | null; r: number } & Pick<SVGProps<SVGElement>, 'stroke' | 'strokeWidth'>

/**
 * 도면, 목록, 범례, 리포트가 함께 쓰는 상태 표시. 원점이 가운데다.
 * 색을 구분하기 어렵거나 흑백으로 인쇄해도 알아보도록 상태마다 모양도 다르게 그린다.
 * 처리 상태가 없는 글(status가 null)은 상태색을 쓰지 않는다.
 */
export function StatusShape({ status, r, ...stroke }: ShapeProps) {
  const shape = { fill: status ? statusColor[status] : 'var(--color-accent)', ...stroke }
  if (status === 'done') return <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.3} {...shape} />
  if (status === 'doing') return <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.2} transform="rotate(45)" {...shape} />
  return <circle r={r} {...shape} />
}

export function StatusMark({ status, isDecorative = false }: { status: Status; isDecorative?: boolean }) {
  return (
    <svg
      viewBox="-8 -8 16 16"
      width={14}
      height={14}
      style={{ flexShrink: 0 }}
      {...(isDecorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': statusLabel[status] })}
    >
      <StatusShape status={status} r={status === 'open' ? 6.5 : 6} />
    </svg>
  )
}
