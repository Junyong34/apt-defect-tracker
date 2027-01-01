import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem } from '@astryxdesign/core/Stack'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { ArrowDownUp, Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { StatusFilter } from './StatusFilter'
import { SearchInput } from './SearchInput'
import { useListFilters } from './useListFilters'
import { statusLabel } from '../domain/format'
import type { Status } from '../domain/types'
import type { DefectSort, ResidentDefectFilters } from '../pages/resident/defectFilters'

export function FilterToggle({
  label,
  active,
  onChange,
  icon,
}: {
  label: string
  active: boolean
  onChange: (value: boolean) => void
  icon?: ReactNode
}) {
  return (
    <ToggleButton
      label={label}
      className="filter-chip"
      icon={active ? <Icon icon={Check} size="sm" /> : icon}
      isPressed={active}
      onPressedChange={onChange}
    />
  )
}

export function SortButton({ sort, className }: { sort: DefectSort; className?: string }) {
  const { set } = useListFilters()
  return (
    <Button
      className={className}
      icon={<Icon icon={ArrowDownUp} size="sm" />}
      variant="ghost"
      size="md"
      label={sort === 'no' ? '번호순' : '최신순'}
      onClick={() => set({ sort: sort === 'no' ? 'newest' : 'no', page: null })}
    />
  )
}

type Props = {
  filters: ResidentDefectFilters
  counts: Record<Status, number>
  spaces: { value: string; label: string }[]
  unplaced: number
  searchable?: boolean
  onSpaceChange?: () => void
}

export function ResidentFilters({ filters, counts, spaces, unplaced, searchable, onSpaceChange }: Props) {
  const { set } = useListFilters()
  const narrow = useMediaQuery('(max-width: 40em)')
  const tiny = useMediaQuery('(max-width: 23em)')
  const total = counts.open + counts.doing + counts.done
  const statusOptions = (['all', 'open', 'doing', 'done'] as const).map((value) => ({
    value,
    label: value === 'all' ? `전체 ${total}` : `${statusLabel[value]} ${counts[value]}`,
  }))
  const changeStatus = (status: string | null) => set({ status, page: null })

  return (
    <HStack className="resident-filters" gap={2} wrap="wrap" vAlign="center">
      {tiny || total >= 100 ? (
        <Selector
          label="처리 상태"
          isLabelHidden
          presentation="adaptive"
          width={narrow ? '100%' : '11rem'}
          options={statusOptions}
          value={filters.status}
          onChange={changeStatus}
        />
      ) : (
        <StackItem style={{ width: narrow ? '100%' : 'auto' }}>
          <StatusFilter fill={narrow} value={filters.status} counts={counts} onChange={changeStatus} />
        </StackItem>
      )}
      <HStack gap={2} vAlign="center" width={narrow ? '100%' : undefined} wrap="wrap">
        <StackItem style={{ flex: '1 1 9rem', minWidth: 'min(100%, 8rem)' }}>
          <Selector
            label="공간"
            isLabelHidden
            hasClear
            presentation="adaptive"
            placeholder="모든 공간"
            width={narrow ? '100%' : '11rem'}
            options={spaces}
            value={filters.space}
            onChange={(space) => {
              onSpaceChange?.()
              set({ space, page: null })
            }}
          />
        </StackItem>
        {(unplaced > 0 || filters.unplacedOnly) && (
          <FilterToggle
            label={`도면 미표시 ${unplaced}`}
            active={filters.unplacedOnly}
            onChange={(on) => set({ pin: on ? 'unplaced' : null, page: null })}
          />
        )}
      </HStack>
      {searchable && (
        <StackItem style={{ flex: '1 1 14rem', minWidth: 'min(100%, 12rem)' }}>
          <SearchInput
            placeholder="번호, 공간, 부위, 설명"
            width="100%"
            value={filters.q}
            onChange={(q) => set({ q: q || null, page: null })}
          />
        </StackItem>
      )}
    </HStack>
  )
}
