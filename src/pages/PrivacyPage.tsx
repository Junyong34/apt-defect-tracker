import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { paths } from '../app/paths'
import { AuthCard } from './auth/AuthCard'

const CONTACT = 'haja28886@gmail.com'

/** 저장하는 항목이나 domain/policy.ts의 권한을 바꾸면 여기도 고친다. */
const sections: { title: string; items: string[] }[] = [
  {
    title: '무엇을 왜 받나요?',
    items: [
      '이메일로 가입할 때: 이메일, 비밀번호, 이름, 동·호수, 관계, 평면 타입. 입주민인지 확인하고 로그인하는 데 써요.',
      '빠른 가입을 할 때: 동·호수, 평면 타입, 카페 닉네임, 간편번호. 카페 댓글과 맞춰 보고 로그인하는 데 써요.',
      '하자를 올릴 때: 하자 위치와 내용, 날짜, 사진. 우리 집 하자를 관리하고 리포트를 만드는 데 써요.',
      '이용하는 동안: 접속 주소와 기기 종류, 로그인 시각, 글을 고치거나 관리자가 처리한 기록. 부정 이용을 막고 문제를 확인하는 데 써요.',
      '사진은 올리기 전에 촬영 위치 정보를 지워요. 얼굴, 가족사진, 우편물은 찍히지 않게 해 주세요.',
    ],
  },
  {
    title: '누가 보나요?',
    items: [
      '가입 정보: 본인과 관리자. 이름이나 닉네임은 같은 집으로 승인된 사람도 볼 수 있어요.',
      '우리 집 하자 글과 사진: 같은 집으로 승인된 사람과 최고 관리자.',
      '공용부와 타입별 하자 글과 사진: 올린 사람과 관리자. 관리자가 공개하면 공용부 글은 모든 입주민이, 타입별 글은 같은 타입 입주민이 볼 수 있어요. 이름과 동·호수는 다른 입주민에게 보이지 않아요.',
      '이사하면 우리 집 하자 글과 사진은 그 집에 남아서, 다음에 승인된 사람이 볼 수 있어요. 남기고 싶지 않으면 이사하기 전에 삭제를 요청해 주세요.',
    ],
  },
  {
    title: '다른 곳에 넘기나요?',
    items: [
      '광고에 쓰거나 팔지 않고, 시공사와 관리사무소에도 넘기지 않아요. 법에 따라 꼭 내야 할 때만 예외예요.',
      '자료 보관은 Supabase와 Cloudflare, 인증 메일 발송은 Google의 서비스를 써요. 해외 회사라서 정보가 한국 밖에서 처리될 수 있어요. 원하지 않으면 가입하지 않거나 삭제를 요청하면 돼요.',
    ],
  },
  {
    title: '언제 지우나요?',
    items: [
      '언제든지 삭제를 요청할 수 있어요. 요청을 받으면 10일 안에 지우고 결과를 알려 드려요.',
      '이 사이트는 하자 접수 기간에만 운영해요. 접수 기간이 끝나면 사이트를 닫고, 30일 안에 모든 정보를 지워요.',
      '화면의 삭제 버튼으로 지운 글은 되살릴 수 있게 보관해요. 완전히 지우려면 아래 메일로 요청해 주세요.',
      '백업에는 지운 정보가 조금 더 남을 수 있고, 사이트를 닫을 때 함께 지워요.',
    ],
  },
  {
    title: '어떻게 요청하나요?',
    items: [
      '내 정보를 보거나, 고치거나, 지우거나, 동의를 취소하고 싶으면 아래 메일로 동·호수와 이름(또는 닉네임)을 보내 주세요. 비밀번호와 간편번호는 보내지 마세요.',
      '본인인지 확인한 뒤 처리해요. 우리 집 글과 사진은 같은 집에 다른 회원이 있으면 먼저 확인해요.',
      '동의하지 않아도 되지만, 입주민인지 확인할 수 없어 가입은 할 수 없어요. 만 14세 미만은 가입할 수 없어요.',
    ],
  },
]

export function PrivacyPage() {
  return (
    <AuthCard title="개인정보 안내" description="입주민이 하자를 기록하려고 만든 사이트예요. 시공사나 관리사무소가 운영하지 않아요." maxWidth={640} footer={<Link href={paths.home}>처음으로</Link>}>
      {sections.map(({ title, items }) => (
        <VStack key={title} gap={2}>
          <Heading level={2}>{title}</Heading>
          <List listStyle="disc">
            {items.map((item) => (
              <ListItem key={item} label={<Text>{item}</Text>} />
            ))}
          </List>
        </VStack>
      ))}
      <VStack gap={2}>
        <Heading level={2}>관리자 연락처</Heading>
        <Text>
          하자 관리 사이트 운영자, <Link href={`mailto:${CONTACT}`}>{CONTACT}</Link>
        </Text>
      </VStack>
    </AuthCard>
  )
}
