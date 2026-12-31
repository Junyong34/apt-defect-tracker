import { Center } from '@astryxdesign/core/Center'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { pageTitleForPath, useRouteHeadingFocus } from '../components/usePageTitle'

type Props = { title: string; description: string; actions?: ReactNode }

export function MessagePage({ title, description, actions }: Props) {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLDivElement>(null)
  useRouteHeadingFocus(mainRef, pageTitleForPath(pathname))

  return (
    <Center ref={mainRef} tabIndex={-1} className="route-focus-target" minHeight="100dvh" padding={4}>
      <EmptyState headingLevel={1} title={title} description={description} actions={actions} />
    </Center>
  )
}
