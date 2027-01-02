import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Fragment, useState } from 'react'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { groupGuide, readGuideBody, searchGuide, splitPhones, type GuideLine, type GuideSection } from '../../domain/moveInGuide'

/** 번호를 누르면 전화 앱이 열린다. */
function WithPhones({ text }: { text: string }) {
  return splitPhones(text).map((part, i) =>
    i % 2 === 1 ? (
      <Link key={i} href={`tel:${part.replaceAll('-', '')}`} label={`${part} 전화 걸기`}>
        {part}
      </Link>
    ) : (
      part
    ),
  )
}

// 날짜에 이어지는 운영시간과 점심시간은 각각 새 줄에서 읽는다.
function scheduleLines(value: string) {
  return value
    .replace(/(\d{4}\.\d{1,2}\.\d{1,2}\.?\([월화수목금토일]\)) +(?=\d{1,2}:\d{2})/g, '$1\n')
    .replace(/(\d{1,2}:\d{2}\.?) +(?=점심시간)/g, '$1\n')
}

function GuideBody({ lines }: { lines: GuideLine[] }) {
  const blocks: GuideLine[][] = []
  for (const line of lines) {
    const last = blocks.at(-1)
    if (last && last[0].kind === line.kind && line.kind !== 'heading') last.push(line)
    else blocks.push([line])
  }

  return (
    <VStack className="guide-body">
      {blocks.map((block, i) => {
        const first = block[0]
        if (first.kind === 'heading') return <Text key={i} as="h3" size="lg" textWrap="balance">{first.text}</Text>
        if (first.kind === 'row') return (
          <dl key={i} className="guide-facts">
            {block.map((line, j) => line.kind === 'row' && (
              <Fragment key={j}>
                <dt><Text type="supporting">{line.label}</Text></dt>
                <dd><Text hasTabularNumbers><WithPhones text={scheduleLines(line.text)} /></Text></dd>
              </Fragment>
            ))}
          </dl>
        )
        if (block.length === 1) return <Text key={i} as="p"><WithPhones text={first.text} /></Text>
        return (
          <ul key={i} className="guide-notes">
            {block.map((line, j) => <li key={j}><Text><WithPhones text={line.text} /></Text></li>)}
          </ul>
        )
      })}
    </VStack>
  )
}

function GuidePreview({ lines }: { lines: GuideLine[] }) {
  return (
    <VStack gap={2}>
      {lines.map((line, i) => (
        <VStack key={i}>
          {line.kind === 'row' && <Text type="supporting">{line.label}</Text>}
          <Text color="secondary" hasTabularNumbers={line.kind === 'row'}><WithPhones text={line.text} /></Text>
        </VStack>
      ))}
    </VStack>
  )
}

type ItemProps = { section: GuideSection; /** 접혀 있을 때 보여줄, 찾은 말이 든 줄 */ found?: GuideLine[]; startsOpen?: boolean }

function GuideItem({ section, found = [], startsOpen = false }: ItemProps) {
  const [isOpen, setIsOpen] = useState(startsOpen)
  const source = section.pages ? `출처: 입주안내문 ${section.pages}쪽` : '입주안내문에 없는 내용으로, 이 사이트에서 덧붙인 안내입니다.'
  return (
    <VStack gap={2} paddingBlock={2}>
      <Collapsible trigger={<Text type={isOpen || found.length > 0 ? 'large' : 'body'}>{section.title}</Text>} isOpen={isOpen} onOpenChange={setIsOpen}>
        {isOpen && (
          <VStack gap={3} paddingBlock={2}>
            <GuideBody lines={readGuideBody(section.body)} />
            <Text type="supporting">{source}</Text>
          </VStack>
        )}
      </Collapsible>
      {!isOpen && found.length > 0 && (
        <VStack gap={2}>
          <GuidePreview lines={found} />
          <Text type="supporting">{source}</Text>
        </VStack>
      )}
    </VStack>
  )
}

export function MoveInGuidePage() {
  const query = useQuery('move-in-guide', (api) => api.listMoveInGuide())
  const [words, setWords] = useState('')
  const isSearching = words.trim() !== ''

  return (
    <Page title="입주안내문" width="narrow" back={{ label: '홈', href: paths.home }}>
      <QueryView query={query}>
        {(sections) => {
          const { hits, isPartial } = searchGuide(sections, words)
          return (
            <VStack gap={4}>
              <Banner
                status="warning"
                title="최신 내용이 아닐 수 있습니다"
                description={
                  <>
                    입주 전에 나온 안내문이라 날짜, 금액, 전화번호가 바뀌었을 수 있습니다. 중요한 일은 관리사무소나 LH에 확인해 주세요. 지금 쓰는 번호는 <Link href={paths.contacts} type="supporting">연락처</Link>에 있습니다.
                  </>
                }
              />
              <VStack gap={2}>
                <TextInput label="입주안내문 검색" isLabelHidden type="search" startIcon="search" hasClear width="100%" placeholder="궁금한 말 (예: 분리수거, 취득세)" value={words} onChange={setWords} />
                <Text type="supporting" role="status" hasTabularNumbers>
                  {isSearching ? `검색 결과 ${hits.length}개${isPartial ? ' · 모든 말이 든 항목이 없어 비슷한 항목을 보여줍니다' : ''}` : `전체 ${sections.length}개 · 출처: LH 입주안내문`}
                </Text>
              </VStack>
              {isSearching && hits.length > 0 && (
                <VStack role="region" aria-label="검색 결과" paddingInline={4} paddingBlock={2} className="resident-surface">
                  {hits.map(({ section, lines }, i) => (
                    <Fragment key={section.no}>
                      {i > 0 && <Divider />}
                      {/* 보여줄 줄이 없는 하나뿐인 결과는 바로 펼친다. */}
                      <GuideItem key={String(hits.length === 1 && lines.length === 0)} section={section} found={lines} startsOpen={hits.length === 1 && lines.length === 0} />
                    </Fragment>
                  ))}
                </VStack>
              )}
              {!isSearching &&
                groupGuide(sections).map((group) => (
                  <VStack key={group.chapter} role="region" aria-label={group.chapter} gap={1} paddingInline={4} paddingBlock={3} className="resident-surface">
                    <Heading level={2}>{group.chapter}</Heading>
                    {group.sections.map((section) => <GuideItem key={section.no} section={section} />)}
                  </VStack>
                ))}
              {(sections.length === 0 || (isSearching && hits.length === 0)) && (
                <VStack className="resident-surface" padding={4}>
                  <EmptyState
                    headingLevel={2}
                    isCompact
                    title={sections.length ? '안내문에 없는 말입니다' : '아직 안내문이 없습니다'}
                    description={sections.length ? '짧은 낱말 하나로 찾아보세요.' : undefined}
                    actions={sections.length ? <Button label="검색어 지우기" variant="soft" onClick={() => setWords('')} /> : undefined}
                  />
                </VStack>
              )}
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
