import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { VStack } from '@astryxdesign/core/Stack'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { paths } from '../../app/paths'

type Props = {
  /** 관리자에게 보이는 가입 정보. 가입 방법마다 받는 항목이 다르다. */
  joinInfo: string
  value: boolean
  onChange: (value: boolean) => void
  isMissing: boolean
}

/** 펼침 내용은 domain/policy.ts의 canRead와 같아야 한다. 권한을 바꾸면 여기도 고친다. */
export function AgreementField({ joinInfo, value, onChange, isMissing }: Props) {
  return (
    <VStack gap={2}>
      <CheckboxInput
        label="가입 확인과 하자 관리를 위해 운영진이 내 가입 정보와 등록한 하자를 확인하는 데 동의합니다"
        value={value}
        onChange={onChange}
        status={isMissing ? { type: 'error', message: '동의해야 신청할 수 있습니다.' } : undefined}
      />
      <Collapsible trigger={<Text color="secondary">누가 무엇을 보나요?</Text>} defaultIsOpen={false}>
        <VStack gap={2}>
          <Text>{`관리자: ${joinInfo}, 공용부와 타입별 하자에 올린 글과 사진`}</Text>
          <Text>최고 관리자: 위 내용과 우리 집 하자 글, 사진</Text>
          <Text>같은 집으로 승인된 사람: 내 이름이나 닉네임, 우리 집 하자 글, 사진</Text>
          <Text>다른 입주민: 관리자가 공개한 공용부와 타입별 글, 사진. 이름과 동·호수는 보이지 않습니다</Text>
        </VStack>
      </Collapsible>
      {/* 적던 내용이 사라지지 않게 새 탭으로 연다. */}
      <Link href={paths.privacy} isExternalLink newTabLabel="(새 탭)">
        개인정보 안내 전체 보기
      </Link>
    </VStack>
  )
}
