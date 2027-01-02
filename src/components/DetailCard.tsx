import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { statusLabel } from '../domain/format'
import type { Status } from '../domain/types'
import { StatusMark } from './StatusMark'

/** 기능별 영역을 나누는 흰 면. action은 제목 오른쪽에 둔다. */
export function DetailCard({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <VStack gap={3} padding={4} className="resident-surface detail-card">
      {title && !action && <Heading level={2}>{title}</Heading>}
      {title && action && (
        <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
          <Heading level={2}>{title}</Heading>
          {action}
        </HStack>
      )}
      {children}
    </VStack>
  )
}

/** 이름은 왼쪽, 값은 오른쪽에 둔다. 가는 선이 한 줄을 이어 준다. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HStack className="detail-row" gap={4} paddingBlock={2} hAlign="between" vAlign="center">
      <StackItem as="dt">
        <Text color="secondary" textWrap="nowrap">
          {label}
        </Text>
      </StackItem>
      <StackItem as="dd">
        <Text justify="end" hasTabularNumbers>
          {children}
        </Text>
      </StackItem>
    </HStack>
  )
}

/** 제목 위에 두는 처리 상태. 색과 모양은 StatusMark의 기준을 그대로 쓴다. */
export function StatusChip({ status }: { status: Status }) {
  return (
    <HStack className="detail-chip" data-status={status} gap={1} paddingInline={2} vAlign="center">
      <StatusMark status={status} isDecorative />
      <Text type="supporting" color="primary" textWrap="nowrap">
        {statusLabel[status]}
      </Text>
    </HStack>
  )
}
