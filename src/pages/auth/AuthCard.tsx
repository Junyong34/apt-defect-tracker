import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'

type Props = { title: string; description?: string; footer?: ReactNode; maxWidth?: number; children?: ReactNode }

export function AuthCard({ title, description, footer, maxWidth = 420, children }: Props) {
  return (
    <Center role="main" minHeight="100dvh" padding={4}>
      <VStack gap={4} width="100%" maxWidth={maxWidth}>
        <Card padding={6}>
          <VStack gap={5}>
            <VStack gap={1}>
              <Text color="secondary">우리 아파트 하자 관리</Text>
              <Heading level={1}>{title}</Heading>
              {description && <Text color="secondary">{description}</Text>}
            </VStack>
            {children}
          </VStack>
        </Card>
        {footer && (
          <VStack hAlign="center" gap={1}>
            {footer}
          </VStack>
        )}
      </VStack>
    </Center>
  )
}
