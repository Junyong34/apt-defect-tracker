import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { ContactList, ContactSearch } from '../../components/ContactList'
import { Page, QueryView } from '../../components/Page'
import { groupContacts, searchContacts } from '../../domain/contacts'

export function ContactsPage() {
  const query = useQuery('contacts', (api) => api.listContacts())
  const [words, setWords] = useState('')

  return (
    <Page title="연락처" width="narrow" back={{ label: '홈', href: paths.home }}>
      <QueryView query={query}>
        {(contacts) => {
          const found = searchContacts(contacts, words)
          return (
            <VStack gap={4}>
              <VStack gap={2}>
                <ContactSearch value={words} onChange={setWords} />
                <Text type="supporting" role="status" hasTabularNumbers>
                  {words.trim() ? `검색 결과 ${found.length}곳` : `전체 ${found.length}곳`}
                </Text>
              </VStack>
              {groupContacts(found).map((group) => (
                <VStack key={group.category} role="region" aria-label={group.category} gap={1} paddingInline={4} paddingBlock={3} className="resident-surface">
                  <Heading level={2}>{group.category}</Heading>
                  <ContactList label={group.category} contacts={group.contacts} />
                </VStack>
              ))}
              {found.length === 0 && (
                <VStack className="resident-surface" padding={4}>
                  <EmptyState
                    headingLevel={2}
                    isCompact
                    title={contacts.length ? '맞는 연락처가 없습니다' : '아직 등록된 연락처가 없습니다'}
                    description={contacts.length ? '다른 이름이나 증상으로 찾아보세요.' : undefined}
                    actions={contacts.length ? <Button label="검색어 지우기" variant="soft" onClick={() => setWords('')} /> : undefined}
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
