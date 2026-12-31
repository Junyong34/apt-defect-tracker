import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { HouseholdCount, ReviewBadge, StatusLabel } from '../../components/labels'
import { defectTitle, shortDate, unitName } from '../../domain/format'
import type { DefectView, Scope } from '../../domain/types'

export function DefectTable({ defects, scope, hrefOf }: { defects: DefectView[]; scope: Scope; hrefOf: (id: string) => string }) {
  const columns: TableColumn<DefectView>[] = [
    {
      key: 'title',
      header: '하자',
      width: proportional(2.4),
      renderCell: (d) => (
        <VStack>
          <Link href={hrefOf(d.id)} weight="semibold">
            {d.no}. {defectTitle(d)}
          </Link>
          <Text type="supporting" maxLines={1}>
            {d.note}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'where',
      header: scope === 'unit' ? '동·호수' : '자세한 위치',
      width: proportional(1.2),
      renderCell: (d) => (d.unit ? unitName(d.unit) : d.placeDetail || '-'),
    },
    ...(scope === 'common'
      ? [{ key: 'planType', header: '구분', width: pixel(100), renderCell: (d: DefectView) => (d.planType ? `${d.planType} 타입` : '시설') }]
      : []),
    ...(scope === 'common'
      ? [{ key: 'review', header: '공개', width: pixel(110), renderCell: (d: DefectView) => d.review && <ReviewBadge review={d.review} /> }]
      : []),
    { key: 'status', header: '처리', width: pixel(110), renderCell: (d) => (d.scope === 'type' ? <HouseholdCount count={d.households} /> : <StatusLabel status={d.status} />) },
    { key: 'trade', header: '공종', width: pixel(90), renderCell: (d) => d.trade || '모름' },
    { key: 'createdOn', header: '등록일', width: pixel(110), renderCell: (d) => shortDate(d.createdOn) },
    { key: 'doneOn', header: '완료일', width: pixel(110), renderCell: (d) => shortDate(d.doneOn) },
  ]
  return (
    <Table data={defects} columns={columns} idKey="id" hasHover emptyState={<EmptyState isCompact title="조건에 맞는 하자가 없습니다" />} />
  )
}
