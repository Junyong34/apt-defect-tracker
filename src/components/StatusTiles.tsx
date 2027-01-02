import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { Grid } from '@astryxdesign/core/Grid'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { statusLabel } from '../domain/format'
import type { Status } from '../domain/types'
import { StatusLabel } from './labels'

const order: Status[] = ['open', 'doing', 'done']

export function StatusTiles({
  counts,
  hrefOf,
  scopeLabel,
  isInset = false,
}: {
  counts: Record<Status, number>
  hrefOf: (status: Status) => string
  scopeLabel?: string
  /** 흰 카드 안에 둘 때. 테두리를 겹치지 않고 옅은 회색 면으로 나눈다. */
  isInset?: boolean
}) {
  return (
    <VStack className={isInset ? 'status-tiles resident-status' : 'status-tiles'}>
      <Grid className="status-tiles-grid" columns={3} gap={3}>
        {order.map((status) => (
          <ClickableCard
            key={status}
            label={`${scopeLabel ? `${scopeLabel} ` : ''}${statusLabel[status]} ${counts[status]}건 보기`}
            href={hrefOf(status)}
            padding={3}
            variant={isInset ? 'muted' : 'default'}
          >
            <VStack className="status-tiles-body" gap={1}>
              <StatusLabel status={status} isDecorative />
              <Text type="display-3" hasTabularNumbers>
                {counts[status]}
              </Text>
            </VStack>
          </ClickableCard>
        ))}
      </Grid>
    </VStack>
  )
}
