import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import logo from '../../assets/luciant.svg'
import { pageTitleForPath, useRouteHeadingFocus } from '../../components/usePageTitle'
import { HelpButton } from '../../help/HelpButton'

type Props = { title: string; description?: string; footer?: ReactNode; maxWidth?: number; children?: ReactNode }

export function AuthCard({ title, description, footer, maxWidth = 420, children }: Props) {
  const { pathname } = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useRouteHeadingFocus(headingRef, pageTitleForPath(pathname))

  return (
    <Center role="main" minHeight="100dvh" padding={4}>
      <VStack gap={4} width="100%" maxWidth={maxWidth}>
        <HStack hAlign="center">
          <img src={logo} alt="LUCIANT" width={140} />
        </HStack>
        <Card padding={6}>
          <VStack gap={5}>
            <VStack gap={1}>
              <HStack vAlign="center" gap={2} wrap="wrap">
                <StackItem size="fill" style={{ minWidth: 'min(100%, 10rem)' }}>
                  <Text color="secondary">우리 아파트 하자 관리</Text>
                </StackItem>
                <HelpButton title={title} />
              </HStack>
              <Heading ref={headingRef} tabIndex={-1} className="route-focus-target" level={1}>
                {title}
              </Heading>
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
