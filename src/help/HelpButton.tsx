import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { use, useState } from 'react'
import { matchPath, useLocation } from 'react-router'
import { usePhotosReady } from '../api/context'
import { GuideContext } from './GuideContext'

/** 지금 주소에 맞는 설명을 연다. 설명이 없는 주소에서는 나오지 않는다. */
export function HelpButton({ title }: { title: string }) {
  const { pathname } = useLocation()
  const guide = use(GuideContext).find(([path]) => matchPath(path, pathname))?.[1]
  const photosReady = usePhotosReady()
  const [isOpen, setIsOpen] = useState(false)
  if (!guide) return null
  const isWaiting = !photosReady && /사진|도면/.test([guide.about, ...guide.steps].join())
  const tips = [...(isWaiting ? ['사진과 도면은 준비 중이라 아직 나오지 않습니다. 지금은 공간을 목록에서 고릅니다.'] : []), ...(guide.tips ?? [])]
  return (
    <>
      <Button label="사용법" size="sm" className="no-print" onClick={() => setIsOpen(true)} />
      {isOpen && (
        <Dialog isOpen onOpenChange={setIsOpen} width={480}>
          <Layout
            height="auto"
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
