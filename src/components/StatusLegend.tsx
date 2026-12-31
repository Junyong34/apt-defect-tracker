import { HStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import type { Status } from '../domain/types'
import { StatusLabel } from './labels'

const order: Status[] = ['open', 'doing', 'done']

/** 도면 위 번호의 색과 모양이 무슨 뜻인지 알려 준다. */
export function StatusLegend() {
  return (
    <HStack gap={4} vAlign="center" wrap="wrap" role="group" aria-label="도면 번호의 색과 모양">
      <Text type="supporting">번호 표시</Text>
      {order.map((status) => (
        <StatusLabel key={status} status={status} />
      ))}
    </HStack>
  )
}
