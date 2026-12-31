import { Badge } from '@astryxdesign/core/Badge'
import { HStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { Text } from '@astryxdesign/core/Text'
import { approvalLabel, reviewLabel, statusLabel } from '../domain/format'
import type { Approval, Review, Status } from '../domain/types'

const statusVariant = { open: 'error', doing: 'warning', done: 'success' } as const

export function StatusLabel({ status }: { status: Status }) {
  return (
    <HStack gap={1.5} vAlign="center">
      <StatusDot variant={statusVariant[status]} label={statusLabel[status]} />
      <Text textWrap="nowrap">{statusLabel[status]}</Text>
    </HStack>
  )
}

export function ReviewBadge({ review }: { review: Review }) {
  const variant = { pending: 'warning', approved: 'success', rejected: 'error' } as const
  return <Badge variant={variant[review]} label={reviewLabel[review]} />
}

export function ApprovalBadge({ approval }: { approval: Approval }) {
  const variant = { pending: 'warning', approved: 'success', rejected: 'neutral', suspended: 'error' } as const
  return <Badge variant={variant[approval]} label={approvalLabel[approval]} />
}
