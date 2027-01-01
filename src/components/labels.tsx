import { Icon } from '@astryxdesign/core/Icon'
import { MapPinOff } from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { HStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { approvalLabel, reviewLabel, statusLabel } from '../domain/format'
import type { Approval, Review, Status } from '../domain/types'
import { StatusMark } from './StatusMark'

export function UnplacedLabel() {
  return (
    <HStack gap={1} vAlign="center">
      <Icon icon={MapPinOff} size="sm" color="secondary" />
      <Text type="supporting" color="secondary" textWrap="nowrap">
        위치 미표시
      </Text>
    </HStack>
  )
}

export function StatusLabel({ status, isDecorative = false }: { status: Status; isDecorative?: boolean }) {
  return (
    <HStack gap={1.5} vAlign="center">
      <StatusMark status={status} isDecorative={isDecorative} />
      <Text weight="medium" textWrap="nowrap">
        {statusLabel[status]}
      </Text>
    </HStack>
  )
}

/** 타입 글에는 처리 상태 대신 같은 하자가 있는 세대 수를 보여준다. */
export function HouseholdCount({ count }: { count: number }) {
  return (
    <Text weight="semibold" color="accent" textWrap="nowrap">
      {count}세대에 있음
    </Text>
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
