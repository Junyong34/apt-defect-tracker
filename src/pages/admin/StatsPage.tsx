import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { Selector } from '@astryxdesign/core/Selector'
import { VStack } from '@astryxdesign/core/Stack'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { useQuery } from '../../api/context'
import type { UnitStat } from '../../api/types'
import { paths } from '../../app/paths'
import { DetailCard } from '../../components/DetailCard'
import { FilterBar } from '../../components/FilterBar'
import { Page, QueryView } from '../../components/Page'
import { PagedList } from '../../components/PagedList'
import { StatusTiles } from '../../components/StatusTiles'
import { shortDate, statusLabel, unitName } from '../../domain/format'
import { pageOf } from '../../domain/page'
import { DongSelector } from './DongSelector'
import { useFilters } from './useFilters'

type Row = UnitStat & { id: string; total: number; left: number }

const SORTS = [
  { value: 'left', label: '남은 하자 많은 순' },
  { value: 'total', label: '전체 하자 많은 순' },
  { value: 'unit', label: '동·호수 순' },
]

const toRow = (stat: UnitStat): Row => {
  const { open, doing, done } = stat.counts
  return { ...stat, id: stat.unit.id, total: open + doing + done, left: open + doing }
}
const byUnit = (a: Row, b: Row) => a.unit.dong - b.unit.dong || a.unit.ho - b.unit.ho
const sorters: Record<string, (a: Row, b: Row) => number> = {
  left: (a, b) => b.left - a.left || byUnit(a, b),
  total: (a, b) => b.total - a.total || byUnit(a, b),
  unit: byUnit,
}

const unitLink = ({ unit }: Row) => (
  <Link href={`${paths.adminDefects}?q=${encodeURIComponent(unitName(unit))}`}>
    {unitName(unit)}
  </Link>
)
const progress = ({ unit, counts, total }: Row) => (
  <ProgressBar label={`${unitName(unit)} 완료율`} isLabelHidden value={counts.done} max={total} hasValueLabel formatValueLabel={() => `${total}건 중 ${counts.done}건 완료`} />
)

const columns: TableColumn<Row>[] = [
  {
    key: 'unit',
    header: '동·호수',
    width: proportional(1.2),
    renderCell: (row) => (
      <VStack>
        {unitLink(row)}
        <Text type="supporting">{row.unit.planType ?? '타입 미정'}</Text>
      </VStack>
    ),
  },
  {
    key: 'left',
    header: '남은 하자',
    width: proportional(1.2),
    renderCell: ({ left, counts }) => (
      <VStack>
        <Text hasTabularNumbers>{left}건</Text>
        {left > 0 && <Text type="supporting">{`${statusLabel.open} ${counts.open} · ${statusLabel.doing} ${counts.doing}`}</Text>}
      </VStack>
    ),
  },
  { key: 'rate', header: '완료율', width: proportional(1.4), renderCell: progress },
  { key: 'lastCreatedOn', header: '마지막 등록일', width: pixel(130), renderCell: (row) => shortDate(row.lastCreatedOn) },
]

export function StatsPage() {
  const query = useQuery('admin-stats', (api) => api.adminStats())
  const { get, page, set } = useFilters()
  const [dong, sort] = [get('dong'), SORTS.find(({ value }) => value === get('sort'))?.value ?? 'left']
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  return (
    <Page title="세대별 하자 통계" description="최고 관리자만 볼 수 있습니다. 지운 글은 세지 않습니다." width="full">
      <QueryView query={query}>
        {(stats) => {
          const rows = stats.units.map(toRow)
          const shown = rows.filter((row) => !dong || String(row.unit.dong) === dong).sort(sorters[sort])
          const empty = <EmptyState isCompact title="등록된 세대 하자가 없습니다" />
          return (
            <VStack gap={4}>
              <DetailCard title="전체 현황">
                <Text color="secondary">{`전체 ${stats.unitCount}세대 중 ${rows.length}세대가 하자를 등록했습니다.`}</Text>
                <StatusTiles isInset scopeLabel="세대 하자" counts={stats.unit} hrefOf={(status) => `${paths.adminDefects}?status=${status}`} />
              </DetailCard>
              <DetailCard title="세대별">
                <FilterBar>
                  <DongSelector dongs={[...new Set(rows.map((row) => row.unit.dong))].sort((a, b) => a - b)} value={dong} onChange={(value) => set({ dong: value })} />
                  <Selector label="정렬" isLabelHidden width={190} options={SORTS} value={sort} onChange={(value) => set({ sort: value })} />
                </FilterBar>
                {/* 세대마다 한 줄로 센 값이라 전부 받아 정렬하고, 보여주는 것만 나눈다. */}
                <PagedList query={{ ...query, data: pageOf(shown, page) }} unit="세대" onPage={(next) => set({ page: next })}>
                  {(units) =>
                    !isNarrow ? (
                      <Table data={units} columns={columns} idKey="id" hasHover emptyState={empty} />
                    ) : units.length === 0 ? (
                      empty
                    ) : (
                      <List hasDividers edge="flush">
                        {units.map((row) => (
                          <ListItem
                            key={row.id}
                            label={unitLink(row)}
                            description={
                              <VStack gap={1}>
                                <Text type="supporting">{`미처리 ${row.counts.open} · 처리 중 ${row.counts.doing}`}</Text>
                                {progress(row)}
                              </VStack>
                            }
                          />
                        ))}
                      </List>
                    )
                  }
                </PagedList>
              </DetailCard>
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
