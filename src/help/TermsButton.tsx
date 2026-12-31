import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { otherTerms, partTerms, symptomTerms, tradeTerms } from './terms'

const sections: [title: string, terms: Record<string, string>][] = [
  ['증상', symptomTerms],
  ['부위', partTerms],
  ['공종', tradeTerms],
  ['리포트에 자주 나오는 말', otherTerms],
]

/** 하자를 고를 때 나오는 말의 뜻을 연다. 쓰던 내용은 그대로 남는다. */
export function TermsButton() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <Button label="용어 설명" size="sm" onClick={() => setIsOpen(true)} />
      {isOpen && (
        <Dialog isOpen onOpenChange={setIsOpen} width={480}>
          <Layout
            height="auto"
            header={<DialogHeader title="용어 설명" subtitle="정확히 몰라도 괜찮습니다. 가장 가까운 것을 고르세요." onOpenChange={setIsOpen} />}
            content={
              <LayoutContent>
                <VStack gap={5}>
                  {sections.map(([title, terms]) => (
                    <VStack key={title} gap={2}>
                      <Heading level={3}>{title}</Heading>
                      <List>
                        {Object.entries(terms).map(([term, meaning]) => (
                          <ListItem key={term} label={<Text weight="semibold">{term}</Text>} description={<Text>{meaning}</Text>} />
                        ))}
                      </List>
                    </VStack>
                  ))}
                </VStack>
              </LayoutContent>
            }
          />
        </Dialog>
      )}
    </>
  )
}
