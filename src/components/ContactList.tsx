import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Contact } from '../domain/contacts'

/** 받아 둔 목록에서 찾으므로 서버에 묻는 SearchInput과 달리 바로 거른다. */
export function ContactSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <TextInput label="연락처 검색" isLabelHidden type="search" startIcon="search" hasClear width="100%" placeholder="이름, 업체, 증상 (예: 후드 소음)" value={value} onChange={onChange} />
}

function CallLink({ name, phone }: Contact) {
  return (
    <Link href={`tel:${phone.replaceAll('-', '')}`} label={`${name} ${phone} 전화 걸기`} className="standalone-link">
      <HStack gap={2} vAlign="center" wrap="nowrap">
        <Icon icon={Phone} size="sm" color="inherit" />
        <Text color="inherit" hasTabularNumbers textWrap="nowrap">
          {phone}
        </Text>
      </HStack>
    </Link>
  )
}

type Props = { label: string; contacts: Contact[]; /** 이름 아래에 운영 시간만 둔다. 홈에서 쓴다. */ isCompact?: boolean; /** 오른쪽에 전화 대신 둘 것. 관리자 화면에서 쓴다. */ renderEnd?: (contact: Contact) => ReactNode }

/** 행을 잘못 눌러 전화가 걸리지 않게 번호만 누를 수 있다. */
export function ContactList({ label, contacts, isCompact = false, renderEnd }: Props) {
  return (
    <List hasDividers edge="flush" aria-label={label}>
      {contacts.map((contact) => {
        const { id, name, phone, company, handles, place, hours, email } = contact
        const lines = isCompact ? [hours].filter(Boolean) : [renderEnd && phone, company, handles, place, hours, renderEnd && email].filter(Boolean)
        const showsMail = Boolean(email) && !renderEnd && !isCompact
        return (
          <ListItem
            key={id}
            label={<Text>{name}</Text>}
            description={
              (lines.length > 0 || showsMail) && (
                <VStack>
                  {lines.map((line) => (
                    <Text key={line} type="supporting">
                      {line}
                    </Text>
                  ))}
                  {showsMail && (
                    <Link href={`mailto:${email}`} type="supporting" className="standalone-link">
                      {email}
                    </Link>
                  )}
                </VStack>
              )
            }
            endContent={renderEnd ? renderEnd(contact) : <CallLink {...contact} />}
          />
        )
      })}
    </List>
  )
}
