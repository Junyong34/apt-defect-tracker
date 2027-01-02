import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { HouseholdCount, ReviewBadge, StatusLabel } from '../../components/labels'
import { MoveIcon } from '../../components/MoveLink'
import { defectTitle, shortDate, unitName } from '../../domain/format'
import type { DefectView, Scope } from '../../domain/types'

const titleOf = (d: DefectView) => `${d.no}. ${defectTitle(d)}`
const whereOf = (d: DefectView) => (d.unit ? unitName(d.unit) : d.planType ? `${d.planType} 타입` : d.placeDetail || '아파트 시설')
/** 공종을 모르는 글이 많아 아는 것만 적는다. */
const noteOf = (d: DefectView) => [d.trade, d.note].filter(Boolean).join(' · ')

/** 공개 중인 글이 대부분이라 승인 대기와 반려만 배지로 알린다. */
const reviewNode = (d: DefectView) => d.review && d.review !== 'approved' && <ReviewBadge review={d.review} />
const statusNode = (d: DefectView) => (d.scope === 'type' ? <HouseholdCount count={d.households} /> : <StatusLabel status={d.status} />)

export function DefectTable({ defects, scope, hrefOf }: { defects: DefectView[]; scope: Scope; hrefOf: (id: string) => string }) {
  // 좁은 화면에서는 표의 오른쪽 열이 잘리므로 목록으로 보여준다.
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  const empty = <EmptyState isCompact title="조건에 맞는 하자가 없습니다" />

  if (isNarrow) {
    if (defects.length === 0) return empty
    return (
      <List hasDividers edge="flush" className="row-list">
        {defects.map((d) => (
          <ListItem
            key={d.id}
            href={hrefOf(d.id)}
            label={<Text>{titleOf(d)}</Text>}
            description={
              <VStack gap={1} hAlign="start">
                <Text type="supporting">{`${whereOf(d)} · ${shortDate(d.createdOn)}`}</Text>
                {reviewNode(d)}
              </VStack>
            }
            endContent={
              <HStack gap={2} vAlign="center" wrap="nowrap">
                {statusNode(d)}
                <MoveIcon />
              </HStack>
            }
          />
        ))}
      </List>
    )
  }

  const columns: TableColumn<DefectView>[] = [
    {
      key: 'title',
      header: '하자',
      width: proportional(2.4),
      renderCell: (d) => (
        <VStack>
          <HStack gap={2} vAlign="center">
            <Link href={hrefOf(d.id)}>{titleOf(d)}</Link>
            {reviewNode(d)}
          </HStack>
          <Text type="supporting" maxLines={1}>
            {noteOf(d)}
          </Text>
        </VStack>
      ),
    },
    { key: 'where', header: scope === 'unit' ? '동·호수' : '위치', width: proportional(1.2), renderCell: whereOf },
    { key: 'status', header: '처리', width: pixel(130), renderCell: statusNode },
    {
      key: 'createdOn',
      header: '등록일',
      width: pixel(130),
      renderCell: (d) => (
        <VStack>
          <Text hasTabularNumbers>{shortDate(d.createdOn)}</Text>
          {d.doneOn && <Text type="supporting">{`${shortDate(d.doneOn)} 완료`}</Text>}
        </VStack>
      ),
    },
  ]
  return <Table data={defects} columns={columns} idKey="id" hasHover emptyState={empty} />
}
