import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useQuery } from '../../api/context'
import type { UnitStat } from '../../api/types'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { StatusTiles } from '../../components/StatusTiles'
import { shortDate, statusLabel, unitName } from '../../domain/format'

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
  <Link href={`${paths.adminDefects}?q=${encodeURIComponent(unitName(unit))}`} weight="semibold">
    {unitName(unit)}
  </Link>
)
const progress = ({ unit, counts, total }: Row) => (
  <ProgressBar label={`${unitName(unit)} 완료율`} isLabelHidden value={counts.done} max={total} hasValueLabel formatValueLabel={() => `${Math.round((counts.done / total) * 100)}%`} />
)

const columns: TableColumn<Row>[] = [
  { key: 'unit', header: '동·호수', width: proportional(1.2), renderCell: unitLink },
  { key: 'planType', header: '타입', width: pixel(80), renderCell: ({ unit }) => unit.planType ?? '미정' },
  { key: 'total', header: '전체', width: pixel(80), align: 'end', renderCell: (row) => row.total },
  { key: 'open', header: statusLabel.open, width: pixel(80), align: 'end', renderCell: ({ counts }) => counts.open },
  { key: 'doing', header: statusLabel.doing, width: pixel(80), align: 'end', renderCell: ({ counts }) => counts.doing },
  { key: 'done', header: statusLabel.done, width: pixel(80), align: 'end', renderCell: ({ counts }) => counts.done },
  { key: 'rate', header: '완료율', width: proportional(1.4), renderCell: progress },
  { key: 'lastCreatedOn', header: '마지막 등록일', width: pixel(130), renderCell: (row) => shortDate(row.lastCreatedOn) },
]

export function StatsPage() {
  const query = useQuery('admin-stats', (api) => api.adminStats())
  const [dong, setDong] = useState<string | null>(null)
  const [sort, setSort] = useState('left')
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  return (
    <Page title="세대별 하자 통계" description="최고 관리자만 볼 수 있습니다. 지운 글은 세지 않습니다." width="full">
      <QueryView query={query}>
        {(stats) => {
          const rows = stats.units.map(toRow)
          const shown = rows.filter((row) => !dong || String(row.unit.dong) === dong).sort(sorters[sort])
          const empty = <EmptyState isCompact title="등록된 세대 하자가 없습니다" />
          return (
            <VStack gap={5}>
              <Text>{`전체 ${stats.unitCount}세대 중 ${rows.length}세대가 하자를 등록했습니다.`}</Text>
              <StatusTiles counts={stats.unit} hrefOf={(status) => `${paths.adminDefects}?status=${status}`} />
              <HStack gap={3} wrap="wrap" vAlign="center">
                <Selector
                  label="동"
                  isLabelHidden
                  hasClear
                  placeholder="모든 동"
                  width={140}
                  options={[...new Set(rows.map((row) => row.unit.dong))].sort((a, b) => a - b).map((value) => ({ value: String(value), label: `${value}동` }))}
                  value={dong}
                  onChange={setDong}
                />
                <Selector label="정렬" isLabelHidden width={190} options={SORTS} value={sort} onChange={setSort} />
                <Text color="secondary">{`${shown.length}세대`}</Text>
              </HStack>
              {!isNarrow ? (
                <Table data={shown} columns={columns} idKey="id" hasHover emptyState={empty} />
              ) : shown.length === 0 ? (
                empty
              ) : (
                <List hasDividers edge="flush">
                  {shown.map((row) => (
                    <ListItem
                      key={row.id}
                      label={unitLink(row)}
                      description={
                        <VStack gap={1}>
                          <Text type="supporting">{`${row.unit.planType ?? '타입 미정'} · 전체 ${row.total} · 미처리 ${row.counts.open} · 처리 중 ${row.counts.doing} · 완료 ${row.counts.done}`}</Text>
                          {progress(row)}
                        </VStack>
                      }
                    />
                  ))}
                </List>
              )}
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
