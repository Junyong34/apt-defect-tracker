import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { isStatus, statusLabel } from '../domain/format'
import type { Status } from '../domain/types'

export type StatusFilterValue = Status | 'all'

type Props = {
  value: StatusFilterValue
  onChange: (value: StatusFilterValue) => void
  fill?: boolean
  size?: 'sm' | 'md'
  counts?: Record<Status, number>
}

export function StatusFilter({ value, onChange, counts, fill, size = 'md' }: Props) {
  const total = counts ? counts.open + counts.doing + counts.done : null
  const withCount = (label: string, count: number | null) => (count === null ? label : `${label} ${count}`)
  return (
    <SegmentedControl
      size={size}
      layout={fill ? 'fill' : 'hug'}
      label="처리 상태"
      value={value}
      onChange={(next) => onChange(isStatus(next) ? next : 'all')}
    >
      <SegmentedControlItem value="all" label={withCount('전체', total)} />
      <SegmentedControlItem value="open" label={withCount(statusLabel.open, counts?.open ?? null)} />
      <SegmentedControlItem value="doing" label={withCount(statusLabel.doing, counts?.doing ?? null)} />
      <SegmentedControlItem value="done" label={withCount(statusLabel.done, counts?.done ?? null)} />
    </SegmentedControl>
  )
}
