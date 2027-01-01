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
  /** 제목을 본문 카드 안의 PageHeading이 보여줄 때 쓴다. 위에는 돌아가기와 사용법만 남는다. */
  isTitleInBody?: boolean
  /** 글과 입력은 narrow, 표와 도면은 wide */
  width?: 'narrow' | 'wide' | 'full'
  children: ReactNode
}

const maxWidths = { narrow: 640, wide: 1080, full: undefined }

/** 화면에 하나뿐인 1단계 제목. 경로가 바뀌면 초점이 여기로 온다. */
export function PageHeading({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useRouteHeadingFocus(headingRef, pageTitleForPath(pathname))
  return (
    <Heading ref={headingRef} tabIndex={-1} className="route-focus-target" level={1}>
      {children}
    </Heading>
  )
}

export function Page({ title, description, back, actions, isTitleInBody = false, width = 'wide', children }: PageProps) {
  const backButton = back && (
    <Button className="flush-start" label={back.label} href={back.href} variant="ghost" size="sm" icon={<Icon icon="chevronLeft" size="sm" />} />
  )
  if (isTitleInBody) {
    return (
      <VStack width="100%" hAlign="center">
        <VStack className="detail-page" gap={4} width="100%" maxWidth={maxWidths[width]}>
          <HStack gap={3} vAlign="center" hAlign="between">
            {backButton}
            <HelpButton title={title} isQuiet />
          </HStack>
          {children}
        </VStack>
      </VStack>
    )
  }

  return (
    <VStack width="100%" hAlign="center">
      <VStack gap={5} width="100%" maxWidth={maxWidths[width]}>
        <VStack gap={2}>
          {backButton && <HStack>{backButton}</HStack>}
          <HStack gap={3} vAlign="center" wrap="wrap">
            <StackItem size="fill" style={{ minWidth: 'min(100%, 14rem)' }}>
              <VStack gap={1}>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  <PageHeading>{title}</PageHeading>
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
