import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { useApi, useQuery } from '../../api/context'
import { ContactList, ContactSearch } from '../../components/ContactList'
import { DetailCard } from '../../components/DetailCard'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { CONTACT_CATEGORIES, groupContacts, searchContacts, type Contact, type ContactInput } from '../../domain/contacts'
import { parseContactInput } from '../../domain/validate'

const blank: ContactInput = { category: 'AS 콜센터', name: '', phone: '', company: '', handles: '', place: '', hours: '', email: '', aliases: '', isMain: false }

const fields: { key: 'name' | 'phone' | 'company' | 'handles' | 'place' | 'hours' | 'email' | 'aliases'; label: string; description?: string }[] = [
  { key: 'name', label: '이름' },
  { key: 'phone', label: '전화번호' },
  { key: 'company', label: '업체' },
  { key: 'handles', label: '맡는 일이나 증상', description: '같은 제품을 여러 업체가 맡으면 꼭 적어 주세요.' },
  { key: 'place', label: '위치' },
  { key: 'hours', label: '운영 시간' },
  { key: 'email', label: '이메일' },
  { key: 'aliases', label: '다른 검색어', description: '띄어 적습니다. 화면에는 나오지 않고 검색할 때만 씁니다.' },
]

type DialogProps = { contact: Contact | null; onDone: () => void; onClose: () => void }

function ContactDialog({ contact, onDone, onClose }: DialogProps) {
  const api = useApi()
  const act = useAction()
  const [input, setInput] = useState<ContactInput>(contact ?? blank)
  const [error, setError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const set = (change: Partial<ContactInput>) => setInput((before) => ({ ...before, ...change }))

  const save = async () => {
    try {
      parseContactInput(input)
    } catch (cause) {
      setError((cause as Error).message)
      return
    }
    setError('')
    if (await act(() => (contact ? api.adminUpdateContact(contact.id, input) : api.adminCreateContact(input)), '연락처를 저장했습니다.')) onDone()
  }
  const remove = async () => {
    if (contact && (await act(() => api.adminDeleteContact(contact.id), '연락처를 삭제했습니다.'))) onDone()
  }

  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={520}>
      <Layout
        header={<DialogHeader title={isDeleting ? '이 연락처를 삭제할까요?' : contact ? '연락처 수정' : '연락처 추가'} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            {isDeleting ? (
              <Text>{`${contact?.name} ${contact?.phone}이(가) 입주민 화면에서 바로 사라집니다.`}</Text>
            ) : (
              <VStack gap={4}>
                <Selector
                  label="분류"
                  options={[...CONTACT_CATEGORIES]}
                  value={input.category}
                  onChange={(value) => set({ category: CONTACT_CATEGORIES.find((category) => category === value) ?? input.category })}
                />
                {fields.map(({ key, label, description }) => (
                  <TextInput key={key} label={label} description={description} isRequired={key === 'name' || key === 'phone'} value={input[key]} onChange={(value) => set({ [key]: value })} />
                ))}
                <CheckboxInput label="홈에 보여주기" description="네 곳까지 고를 수 있습니다." value={input.isMain} onChange={(isMain) => set({ isMain })} />
              </VStack>
            )}
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <VStack gap={2}>
              {error && !isDeleting && (
                <Text role="alert" color="primary">
                  {error}
                </Text>
              )}
              {isDeleting ? (
                <HStack gap={2} hAlign="end">
                  <Button label="돌아가기" variant="ghost" onClick={() => setIsDeleting(false)} />
                  <Button label="삭제하기" variant="destructive" clickAction={remove} />
                </HStack>
              ) : (
                <HStack gap={2} hAlign={contact ? 'between' : 'end'}>
                  {contact && <Button label="삭제" variant="ghost" onClick={() => setIsDeleting(true)} />}
                  <HStack gap={2}>
                    <Button label="취소" variant="ghost" onClick={onClose} />
                    <Button label="저장" variant="primary" clickAction={save} />
                  </HStack>
                </HStack>
              )}
            </VStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

export function ContactsAdminPage() {
  const query = useQuery('contacts', (api) => api.listContacts())
  const [words, setWords] = useState('')
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const close = () => setEditing(null)

  return (
    <Page title="연락처" description="저장하면 입주민 화면에 바로 나옵니다." width="full" actions={<Button label="연락처 추가" variant="primary" onClick={() => setEditing('new')} />}>
      <QueryView query={query}>
        {(contacts) => {
          const groups = groupContacts(searchContacts(contacts, words))
          return (
            <VStack gap={4}>
              <ContactSearch value={words} onChange={setWords} />
              {groups.map(({ category, contacts: rows }) => (
                <DetailCard key={category} title={category}>
                  <ContactList
                    label={category}
                    contacts={rows}
                    renderEnd={(contact) => (
                      <HStack gap={2} vAlign="center">
                        {contact.isMain && <Text type="supporting">홈에 표시</Text>}
                        <Button label="수정" aria-label={`${contact.name} 수정`} size="sm" onClick={() => setEditing(contact)} />
                      </HStack>
                    )}
                  />
                </DetailCard>
              ))}
              {groups.length === 0 && <EmptyState isCompact title={contacts.length ? '맞는 연락처가 없습니다' : '아직 등록된 연락처가 없습니다'} />}
            </VStack>
          )
        }}
      </QueryView>
      {editing && (
        <ContactDialog
          contact={editing === 'new' ? null : editing}
          onClose={close}
          onDone={() => {
            close()
            query.reload()
          }}
        />
      )}
    </Page>
  )
}
