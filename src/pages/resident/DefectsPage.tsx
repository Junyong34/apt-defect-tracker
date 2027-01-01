import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu'
import { FilterToggle, ResidentFilters, SortButton } from '../../components/ResidentFilters'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { Pagination } from '@astryxdesign/core/Pagination'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { LayoutList } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { Page, QueryView } from '../../components/Page'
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
  const isNarrow = useMediaQuery('(max-width: 40em)')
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
    <Page title="우리 집 하자" actions={<RegisterButtons subdued={isSelecting} />}>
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
          const rangeText = view === 'list' && filtered.length > PAGE_SIZE ? ` 중 ${pageStart + 1}~${pageStart + pageRows.length}` : ''
          const summaryText = hasActiveFilter
            ? `조건에 맞는 ${filtered.length}건 (전체 ${defects.length}건)${rangeText}`
            : `총 ${defects.length}건${rangeText}`

          const deletedLabel = deletedCount > 0 ? `지운 글 보기 (${deletedCount})` : '지운 글 보기'
          const groupByRoom = (on: boolean) => set({ view: on ? 'grouped' : null, page: null })

          const toolbarActions = isSelecting ? (
            <Button label="선택 취소" isDisabled={isBulkSaving} variant="ghost" size="md" onClick={() => toggleSelecting(false)} />
          ) : (
            <HStack gap={2} vAlign="center" wrap="wrap">
              <SortButton sort={filters.sort} />
              {!isNarrow && (
                <FilterToggle
                  label="공간별 묶기"
                  icon={<Icon icon={LayoutList} size="sm" />}
                  active={view === 'grouped'}
                  onChange={groupByRoom}
                />
              )}
              {editableVisible.length > 0 && (
                <Button label="선택 처리" variant="secondary" size="md" onClick={() => toggleSelecting(true)} />
              )}
              {isNarrow ? (
                <DropdownMenu button={{ label: '더보기', variant: 'ghost', size: 'md' }} alignment="end">
                  <DropdownMenuCheckboxItem label="공간별 묶기" value={view === 'grouped'} onChange={groupByRoom} />
                  <DropdownMenuItem label={deletedLabel} href={paths.defectsDeleted} />
                </DropdownMenu>
              ) : (
                <Link href={paths.defectsDeleted} className="standalone-link" style={{ whiteSpace: 'nowrap' }}>
                  {deletedLabel}
                  <Icon icon="chevronRight" size="sm" color="inherit" />
                </Link>
              )}
            </HStack>
          )

          return (
            <VStack
              ref={listTopRef}
              gap={3}
              style={{
                scrollMarginBlockStart: 'var(--spacing-4)',
                paddingBlockEnd: isSelecting ? 'calc(var(--spacing-12) * 2)' : undefined,
              }}
            >
              <VStack className="resident-surface" padding={isNarrow ? 3 : 4}>
                <ResidentFilters filters={filters} counts={counts} spaces={spaceOptions} unplaced={unplacedCount} searchable />
              </VStack>

              <VStack
                className="resident-surface"
                paddingInline={isNarrow ? 3 : 5}
                paddingBlock={isNarrow ? 3 : 4}
                gap={2}
              >
                {isNarrow && !isSelecting ? (
                  <VStack gap={2} paddingBlockEnd={1}>
                    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                      <Text type="supporting" color="secondary" hasTabularNumbers role="status">
                        {summaryText}
                        {view === 'grouped' && ' · 공간별'}
                      </Text>
                      {hasActiveFilter && <Button label="필터 초기화" size="sm" variant="ghost" onClick={resetFilters} />}
                    </HStack>
                    <HStack className="defects-toolbar-actions" gap={1} vAlign="center" hAlign="between" wrap="wrap">
                      <SortButton sort={filters.sort} />
                      <HStack gap={1} vAlign="center">
                        {editableVisible.length > 0 && (
                          <Button label="선택 처리" variant="secondary" size="md" onClick={() => toggleSelecting(true)} />
                        )}
                        <DropdownMenu button={{ label: '더보기', variant: 'ghost', size: 'md' }} alignment="end">
                          <DropdownMenuCheckboxItem label="공간별 묶기" value={view === 'grouped'} onChange={groupByRoom} />
                          <DropdownMenuItem label={deletedLabel} href={paths.defectsDeleted} />
                        </DropdownMenu>
                      </HStack>
                    </HStack>
                  </VStack>
                ) : (
                  <HStack gap={2} wrap="wrap" vAlign="center" hAlign="between" paddingBlockEnd={1}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Text type="supporting" color="secondary" hasTabularNumbers role="status">
                        {summaryText}
                        {view === 'grouped' && ' · 공간별'}
                      </Text>
                      {hasActiveFilter && <Button label="필터 초기화" size="sm" variant="ghost" onClick={resetFilters} />}
                    </HStack>
                    {toolbarActions}
                  </HStack>
                )}

                {view === 'grouped' ? (
                  groups.length === 0 ? (
                    <EmptyState
                      headingLevel={2}
                      title={defects.length ? '조건에 맞는 하자가 없습니다' : '아직 등록한 하자가 없습니다'}
                      description={
                        defects.length ? '다른 상태, 공간 또는 검색어로 찾아보세요.' : '위치와 내용을 남겨 두면 리포트로 출력할 수 있습니다.'
                      }
                      actions={hasActiveFilter ? <Button label="필터 초기화" variant="soft" onClick={resetFilters} /> : undefined}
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
                            <DefectList defects={group.defects} hrefOf={hrefOf} showUnitMeta selection={selection} emptyTitle="" />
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
                        defects.length ? '다른 상태, 공간 또는 검색어로 찾아보세요.' : '위치와 내용을 남겨 두면 리포트로 출력할 수 있습니다.'
                      }
                      emptyAction={hasActiveFilter ? <Button label="필터 초기화" variant="soft" onClick={resetFilters} /> : undefined}
                    />
                    {filtered.length > PAGE_SIZE && (
                      <HStack hAlign="center" paddingBlockStart={2}>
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
              </VStack>

              {isSelecting && (
                <Card
                  padding={3}
                  elevation="high"
                  style={{
                    position: 'sticky',
                    bottom: 'var(--photo-bar-bottom)',
                    zIndex: 5,
                    border: '1px solid var(--color-border-emphasized)',
                    borderRadius: 'var(--radius-container)',
                  }}
                >
                  {isNarrow ? (
                    <VStack gap={2}>
                      <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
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
                      <Grid columns={2} gap={2}>
                        <Button
                          label="처리 중으로"
                          size="md"
                          variant="secondary"
                          isDisabled={activeSelected.length === 0 || isBulkSaving}
                          isLoading={isBulkSaving}
                          onClick={() => setBulkStatus('doing')}
                        />
                        <Button
                          label="완료 처리"
                          size="md"
                          variant="primary"
                          isDisabled={activeSelected.length === 0 || isBulkSaving}
                          isLoading={isBulkSaving}
                          onClick={() => setBulkStatus('done')}
                        />
                      </Grid>
                    </VStack>
                  ) : (
                    <HStack gap={3} vAlign="center" wrap="wrap">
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
                          size="md"
                          variant="secondary"
                          isDisabled={activeSelected.length === 0 || isBulkSaving}
                          isLoading={isBulkSaving}
                          onClick={() => setBulkStatus('doing')}
                        />
                        <Button
                          label="완료 처리"
                          size="md"
                          variant="primary"
                          isDisabled={activeSelected.length === 0 || isBulkSaving}
                          isLoading={isBulkSaving}
                          onClick={() => setBulkStatus('done')}
                        />
                      </HStack>
                    </HStack>
                  )}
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
                  actionVariant="primary"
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
