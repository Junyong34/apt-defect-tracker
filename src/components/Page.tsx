import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Icon } from '@astryxdesign/core/Icon'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import type { QueryState } from '../api/context'
import { HelpButton } from '../help/HelpButton'
import { PageLoading } from '../pages/PageLoading'
import { pageTitleForPath, useRouteHeadingFocus } from './usePageTitle'

type PageProps = {
  title: string
  description?: ReactNode
  back?: { label: string; href: string }
  actions?: ReactNode
  /** 글과 입력은 narrow, 표와 도면은 wide */
  width?: 'narrow' | 'wide' | 'full'
  children: ReactNode
}

const maxWidths = { narrow: 640, wide: 1080, full: undefined }

export function Page({ title, description, back, actions, width = 'wide', children }: PageProps) {
  const { pathname } = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useRouteHeadingFocus(headingRef, pageTitleForPath(pathname))

  return (
    <VStack width="100%" hAlign="center">
      <VStack gap={5} width="100%" maxWidth={maxWidths[width]}>
        <VStack gap={2}>
          {back && (
            <HStack>
              <Button className="flush-start" label={back.label} href={back.href} variant="ghost" size="sm" icon={<Icon icon="chevronLeft" size="sm" />} />
            </HStack>
          )}
          <HStack gap={3} vAlign="center" wrap="wrap">
            <StackItem size="fill" style={{ minWidth: 'min(100%, 14rem)' }}>
              <VStack gap={1}>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  <Heading ref={headingRef} tabIndex={-1} className="route-focus-target" level={1}>
                    {title}
                  </Heading>
                  <HelpButton title={title} />
                </HStack>
                {description && <Text color="secondary">{description}</Text>}
              </VStack>
            </StackItem>
            {actions && (
              <HStack className="page-actions" gap={2} wrap="wrap">
                {actions}
              </HStack>
            )}
          </HStack>
        </VStack>
        {children}
      </VStack>
    </VStack>
  )
}

export function QueryView<T>({ query, children }: { query: QueryState<T>; children: (data: T) => ReactNode }) {
  if (query.error) {
    const isMissing = query.error.code === 'not_found'
    return (
      <EmptyState
        headingLevel={2}
        title={isMissing ? '없는 글입니다' : '불러오지 못했습니다'}
        description={isMissing ? '지워졌거나 볼 수 없는 글입니다.' : query.error.message}
        actions={isMissing ? undefined : <Button label="다시 불러오기" onClick={query.reload} />}
      />
    )
  }
  if (query.data === undefined) return <PageLoading />
  return children(query.data)
}
