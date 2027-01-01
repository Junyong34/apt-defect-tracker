import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { VStack } from '@astryxdesign/core/Stack'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { paths } from '../../app/paths'

type Props = { value: boolean; onChange: (value: boolean) => void; isMissing: boolean }

/** 보는 사람을 적은 문장은 domain/policy.ts의 canRead와 같아야 한다. 권한을 바꾸면 여기도 고친다. */
export function AgreementField({ value, onChange, isMissing }: Props) {
  return (
    <VStack gap={2}>
      <CheckboxInput
        label="가입 정보와 등록한 하자 데이터를 저장소에 보관하는 데 동의합니다"
        value={value}
        onChange={onChange}
        status={isMissing ? { type: 'error', message: '동의해야 신청할 수 있습니다.' } : undefined}
      />
      <VStack gap={1}>
        <Text type="supporting" weight="bold">같은 동·호수 계정과 최고 관리자만 우리 집 하자를 볼 수 있습니다.</Text>
        <Text type="supporting" weight="bold">하자와 관련 없는 이미지는 올리지 말아 주세요.</Text>
      </VStack>
      {/* 적던 내용이 사라지지 않게 새 탭으로 연다. */}
      <Link href={paths.privacy} isExternalLink newTabLabel="(새 탭)">
        개인정보 안내 전체 보기
      </Link>
    </VStack>
  )
}
