import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { paths } from '../../app/paths'
import { AuthCard } from './AuthCard'

export function SignupMethodPage() {
  return (
    <AuthCard
      title="가입 신청"
      description="어느 쪽으로 가입해도 관리자가 확인한 뒤 이용할 수 있습니다."
      footer={
        <Text>
          이미 가입했나요? <Link href={paths.login}>로그인</Link>
        </Text>
      }
    >
      <VStack gap={5}>
        <VStack gap={2}>
          <Button label="카페 닉네임으로 빠른 가입" variant="primary" size="lg" width="100%" href={paths.signupQuick} />
          <Text color="secondary">동·호수, 닉네임, 숫자 6자리만 정하고 카페에 댓글을 남기면 됩니다.</Text>
        </VStack>
        <VStack gap={2}>
          <Button label="이메일로 가입" size="lg" width="100%" href={paths.signupEmail} />
          <Text color="secondary">카페를 쓰지 않거나 관리자를 맡을 분은 이쪽으로 가입해 주세요.</Text>
        </VStack>
      </VStack>
    </AuthCard>
  )
}
