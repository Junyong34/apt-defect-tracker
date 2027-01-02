import { Icon } from '@astryxdesign/core/Icon'
import { CircleHelp } from 'lucide-react'
import { paths } from '../app/paths'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { use, useState } from 'react'
import { matchPath, useLocation } from 'react-router'
import { GuideContext } from './GuideContext'

/** 지금 주소에 맞는 설명을 연다. 설명이 없는 주소에서는 나오지 않는다. */
export function HelpButton({ title, isQuiet = false }: { title: string; isQuiet?: boolean }) {
  const { pathname } = useLocation()
  const compact = isQuiet || pathname === paths.home || pathname === paths.defects || pathname === paths.floorplan || pathname === paths.contacts || pathname.startsWith(paths.admin)
  const guide = use(GuideContext).find(([path]) => matchPath(path, pathname))?.[1]
  const [isOpen, setIsOpen] = useState(false)
  if (!guide) return null
  const tips = guide.tips ?? []
  return (
    <>
      <Button
        label="사용법"
        variant={compact ? 'ghost' : 'secondary'}
        icon={compact && <Icon icon={CircleHelp} size="sm" />}
        size="sm"
        className={compact ? 'no-print help-trigger' : 'no-print'}
        style={{ flexShrink: 0 }}
        onClick={() => setIsOpen(true)}
      />
      {isOpen && (
        <Dialog isOpen onOpenChange={setIsOpen} width={480}>
          <Layout
            header={<DialogHeader title="사용법" subtitle={title} onOpenChange={setIsOpen} />}
            content={
              <LayoutContent>
                <VStack gap={5}>
                  <Text>{guide.about}</Text>
                  <VStack gap={2}>
                    <Heading level={3}>이렇게 하세요</Heading>
                    <List listStyle="decimal">
                      {guide.steps.map((step) => (
                        <ListItem key={step} label={<Text>{step}</Text>} />
                      ))}
                    </List>
                  </VStack>
                  {tips.length > 0 && (
                    <VStack gap={2}>
                      <Heading level={3}>알아두세요</Heading>
                      <List listStyle="disc">
                        {tips.map((tip) => (
                          <ListItem key={tip} label={<Text>{tip}</Text>} />
                        ))}
                      </List>
                    </VStack>
                  )}
                </VStack>
              </LayoutContent>
            }
          />
        </Dialog>
      )}
    </>
  )
}
