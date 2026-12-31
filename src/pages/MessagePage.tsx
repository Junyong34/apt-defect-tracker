import { Center } from '@astryxdesign/core/Center'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import type { ReactNode } from 'react'

type Props = { title: string; description: string; actions?: ReactNode }

export function MessagePage({ title, description, actions }: Props) {
  return (
    <Center minHeight="100dvh" padding={4}>
      <EmptyState headingLevel={1} title={title} description={description} actions={actions} />
    </Center>
  )
}
