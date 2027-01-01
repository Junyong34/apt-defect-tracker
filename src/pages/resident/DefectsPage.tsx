import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Link } from '@astryxdesign/core/Link'
import { Pagination } from '@astryxdesign/core/Pagination'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { Page, QueryView } from '../../components/Page'
import { SearchInput } from '../../components/SearchInput'
import { StatusFilter } from '../../components/StatusFilter'
import { useAction } from '../../components/useAction'
import { useListFilters } from '../../components/useListFilters'
import { statusLabel } from '../../domain/format'
import { PAGE_SIZE } from '../../domain/page'
import type { DefectView, Status } from '../../domain/types'
import {
  filterAndSortDefects,
  groupBySpace,
  readResidentFilters,
  statusCountsOf,
  summarizeSpaces,
  type DefectViewMode,
} from './defectFilters'
import { RegisterButtons } from './RegisterButtons'

export function DefectsPage() {
  const api = useApi()
  const act = useAction()
  const isNarrow = useMediaQuery('(max-width: 640px)')
  const listTopRef = useRef<HTMLElement>(null)
  const [params] = useSearchParams()
  const { get, search, set } = useListFilters()
  const query = useQuery('defects', async (a) => {
    const [defects, deleted] = await Promise.all([a.listDefects(), a.listDeleted().catch(() => [] as DefectView[])])
    return { defects, deletedCount: deleted.length }
  })

  const [isSelecting, setIsSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkStatus, setBulkStatus] = useState<Status | null>(null)
  const [isBulkSaving, setIsBulkSaving] = useState(false)

  const filters = readResidentFilters(params, 'newest')
  const view: DefectViewMode = get('view') === 'grouped' ? 'grouped' : 'list'
  const rawPage = Number(get('page')) || 1

  const resetFilters = () => set({ status: null, space: null, q: null, pin: null, page: null })

  const toggleSelecting = (next: boolean) => {
    setIsSelecting(next)
    if (!next) setSelectedIds([])
  }

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const runBulkStatus = async (defects: readonly DefectView[], nextStatus: Status) => {
    const targets = defects.filter((d) => selectedIds.includes(d.id) && d.canSetStatus && d.status !== nextStatus)
    setBulkStatus(null)
    if (targets.length === 0) {
      toggleSelecting(false)
      return
    }
    setIsBulkSaving(true)
    const ok = await act(async () => {
      for (const item of targets) await api.setDefectStatus(item.id, nextStatus)
    }, `${targets.length}건을 '${statusLabel[nextStatus]}'(으)로 바꿨습니다.`)
    setIsBulkSaving(false)
    if (ok) {
      toggleSelecting(false)
      query.reload()
    }
  }

  return (
    <Page title="우리 집 하자" actions={<RegisterButtons />}>
      <QueryView query={query}>
        {({ defects, deletedCount }) => {
          const counts = statusCountsOf(defects)
          const spaceSummaries = summarizeSpaces(defects)
          const spaceOptions = [...spaceSummaries]
            .toSorted((a, b) => a.space.localeCompare(b.space, 'ko'))
            .map(({ space, total }) => ({ value: space, label: `${space} (${total})` }))
          const unplacedCount = defects.filter((d) => !d.pin).length
          const filtered = filterAndSortDefects(defects, filters)
          const hasActiveFilter = filters.status !== 'all' || filters.space !== null || filters.q.trim() !== '' || filters.unplacedOnly
          const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
          const currentPage = Math.min(Math.max(1, rawPage), totalPages)
          const pageStart = (currentPage - 1) * PAGE_SIZE
          const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE)
          const visibleRows = view === 'grouped' ? filtered : pageRows
          const editableVisible = visibleRows.filter((d) => d.canSetStatus)
          const activeSelected = selectedIds.filter((id) => filtered.some((d) => d.id === id && d.canSetStatus))
          const allVisibleSelected = editableVisible.length > 0 && editableVisible.every((d) => activeSelected.includes(d.id))
          const groups = view === 'grouped' ? groupBySpace(filtered) : []

          const selection = isSelecting
            ? {
                ids: activeSelected,
                onToggle: toggleSelected,
                canSelect: (d: DefectView) => d.canSetStatus,
              }
            : undefined

          const hrefOf = (d: DefectView) => `${paths.defect(d.id)}${search}`
          const rangeText =
            view === 'list' && filtered.length > PAGE_SIZE
              ? ` 중 ${pageStart + 1}~${pageStart + pageRows.length}`
              : ''
          const summaryText = hasActiveFilter
            ? `조건에 맞는 ${filtered.length}건 (전체 ${defects.length}건)${rangeText}`
            : `총 ${defects.length}건${rangeText}`

          return (
            <VStack ref={listTopRef} gap={4} style={{ scrollMarginBlockStart: 'var(--spacing-4)' }}>
              <HStack gap={3} wrap="wrap" vAlign="center">
                <StatusFilter
                  value={filters.status}
                  counts={counts}
                  onChange={(next) => set({ status: next === 'all' ? null : next, page: null })}
                />
                <Selector
                  label="공간"
                  isLabelHidden
                  hasClear
                  placeholder="모든 공간"
                  width={isNarrow ? '100%' : 190}
                  options={spaceOptions}
                  value={filters.space}
                  onChange={(next) => set({ space: next, page: null })}
                />
                <SearchInput
                  placeholder="번호, 공간, 부위, 설명"
                  width={isNarrow ? '100%' : 220}
                  value={filters.q}
                  onChange={(next) => set({ q: next || null, page: null })}
                />
              </HStack>

              <HStack gap={2} wrap="wrap" vAlign="center" hAlign="between">
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text color="secondary" hasTabularNumbers role="status">
                    {summaryText}
                  </Text>
                  {hasActiveFilter && <Button label="필터 초기화" size="sm" variant="ghost" onClick={resetFilters} />}
                </HStack>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  {unplacedCount > 0 && (
                    <ToggleButton
                      label={`도면 미표시 ${unplacedCount}`}
                      size="sm"
                      isPressed={filters.unplacedOnly}
                      onPressedChange={(on) => set({ pin: on ? 'unplaced' : null, page: null })}
                    />
                  )}
                  <Button
                    label={filters.sort === 'no' ? '정렬: 번호순' : '정렬: 최신순'}
                    size="sm"
                    variant="ghost"
                    onClick={() => set({ sort: filters.sort === 'no' ? 'newest' : 'no', page: null })}
                  />
                  <ToggleButton
                    label="공간별 묶기"
                    size="sm"
                    isPressed={view === 'grouped'}
                    onPressedChange={(on) => set({ view: on ? 'grouped' : null, page: null })}
                  />
                  {editableVisible.length > 0 && (
                    <ToggleButton label="선택 처리" size="sm" isPressed={isSelecting} onPressedChange={toggleSelecting} />
                  )}
                  <Link href={paths.defectsDeleted} className="standalone-link">
                    {deletedCount > 0 ? `지운 글 보기 (${deletedCount})` : '지운 글 보기'}
                  </Link>
                </HStack>
              </HStack>

              {view === 'grouped' ? (
                groups.length === 0 ? (
                  <EmptyState
                    headingLevel={2}
                    title={defects.length ? '조건에 맞는 하자가 없습니다' : '아직 등록한 하자가 없습니다'}
                    description={
                      defects.length
                        ? '다른 상태, 공간 또는 검색어로 찾아보세요.'
                        : '위치와 내용을 남겨 두면 리포트로 출력할 수 있습니다.'
                    }
                    actions={hasActiveFilter ? <Button label="필터 초기화" onClick={resetFilters} /> : undefined}
                  />
                ) : (
                  <VStack gap={3}>
                    {groups.map((group) => {
                      const groupCounts = statusCountsOf(group.defects)
                      return (
                        <Collapsible
                          key={group.space}
                          defaultIsOpen={groups.length <= 3}
                          trigger={
                            <HStack gap={3} vAlign="center" wrap="wrap">
                              <Heading level={2}>{group.space}</Heading>
                              <Text color="secondary" hasTabularNumbers>
                                {group.defects.length}건 · 미처리 {groupCounts.open} · 처리 중 {groupCounts.doing} · 완료 {groupCounts.done}
                              </Text>
                            </HStack>
                          }
                        >
                          <DefectList
                            defects={group.defects}
                            hrefOf={hrefOf}
                            showUnitMeta
                            selection={selection}
                            emptyTitle=""
                          />
                        </Collapsible>
                      )
                    })}
                  </VStack>
                )
              ) : (
                <>
                  <DefectList
                    defects={pageRows}
                    hrefOf={hrefOf}
                    showUnitMeta
                    selection={selection}
                    emptyTitle={defects.length ? '조건에 맞는 하자가 없습니다' : '아직 등록한 하자가 없습니다'}
                    emptyDescription={
                      defects.length
                        ? '다른 상태, 공간 또는 검색어로 찾아보세요.'
                        : '위치와 내용을 남겨 두면 리포트로 출력할 수 있습니다.'
                    }
                    emptyAction={hasActiveFilter ? <Button label="필터 초기화" onClick={resetFilters} /> : undefined}
                  />
                  {filtered.length > PAGE_SIZE && (
                    <HStack hAlign="center">
                      <Pagination
                        label="쪽 이동"
                        variant={isNarrow ? 'compact' : 'pages'}
                        page={currentPage}
                        totalItems={filtered.length}
                        pageSize={PAGE_SIZE}
                        onChange={(next) => {
                          set({ page: next > 1 ? String(next) : null })
                          listTopRef.current?.scrollIntoView?.({ block: 'start' })
                        }}
                      />
                    </HStack>
                  )}
                </>
              )}

              {isSelecting && (
                <Card padding={3} elevation="med" style={{ position: 'sticky', bottom: 'var(--photo-bar-bottom)', zIndex: 1 }}>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StackItem size="fill" style={{ minWidth: 'min(100%, 10rem)' }}>
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <Text weight="semibold" hasTabularNumbers>
                          {activeSelected.length}건 선택
                        </Text>
                        <Button
                          label={allVisibleSelected ? '선택 해제' : '보이는 항목 모두 선택'}
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            if (allVisibleSelected) {
                              setSelectedIds((prev) => prev.filter((id) => !editableVisible.some((d) => d.id === id)))
                            } else {
                              setSelectedIds((prev) => [...new Set([...prev, ...editableVisible.map((d) => d.id)])])
                            }
                          }}
                        />
                      </HStack>
                    </StackItem>
                    <HStack gap={2} wrap="wrap">
                      <Button
                        label="처리 중으로"
                        size="sm"
                        variant="permission"
                        isDisabled={activeSelected.length === 0 || isBulkSaving}
                        isLoading={isBulkSaving}
                        onClick={() => setBulkStatus('doing')}
                      />
                      <Button
                        label="완료 처리"
                        size="sm"
                        variant="permission-primary"
                        isDisabled={activeSelected.length === 0 || isBulkSaving}
                        isLoading={isBulkSaving}
                        onClick={() => setBulkStatus('done')}
                      />
                      <Button label="닫기" size="sm" variant="ghost" onClick={() => toggleSelecting(false)} />
                    </HStack>
                  </HStack>
                </Card>
              )}

              {bulkStatus && (
                <AlertDialog
                  isOpen
                  onOpenChange={() => setBulkStatus(null)}
                  title={`선택한 ${activeSelected.length}건을 '${statusLabel[bulkStatus]}'(으)로 바꿀까요?`}
                  description={
                    bulkStatus === 'done'
                      ? '이미 완료된 항목은 그대로 두고, 나머지 항목의 완료일이 오늘로 기록됩니다.'
                      : "이미 '처리 중'인 항목은 그대로 두고 나머지 항목의 상태만 바꿉니다."
                  }
                  cancelLabel="취소"
                  actionLabel={bulkStatus === 'done' ? '완료 처리' : '처리 중으로 변경'}
                  actionVariant={bulkStatus === 'done' ? 'permission-primary' : 'permission'}
                  onAction={() => void runBulkStatus(defects, bulkStatus)}
                />
              )}
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
