import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { isStatus, statusLabel } from '../domain/format'
import type { Status } from '../domain/types'

export type StatusFilterValue = Status | 'all'

export function StatusFilter({ value, onChange }: { value: StatusFilterValue; onChange: (value: StatusFilterValue) => void }) {
  return (
    <SegmentedControl label="처리 상태" value={value} onChange={(next) => onChange(isStatus(next) ? next : 'all')}>
      <SegmentedControlItem value="all" label="전체" />
      <SegmentedControlItem value="open" label={statusLabel.open} />
      <SegmentedControlItem value="doing" label={statusLabel.doing} />
      <SegmentedControlItem value="done" label={statusLabel.done} />
    </SegmentedControl>
  )
}
