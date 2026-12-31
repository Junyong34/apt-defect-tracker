import { Button } from '@astryxdesign/core/Button'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../../api/context'
import { useSession } from '../../auth/SessionContext'
import { useAction } from '../../components/useAction'
import { AuthCard } from './AuthCard'

export function VerifyEmailPage() {
  const session = useSession()
  const { confirmEmail, resendEmail, signOut } = useAuth()
  const act = useAction()
  const email = (session.status === 'signedIn' && session.email) || ''
  return (
    <AuthCard title="이메일을 인증해 주세요" description={`${email}로 보낸 메일의 링크를 누르면 비밀번호를 정하는 화면이 열립니다.`}>
      <VStack gap={4}>
        {/* 이미 가입한 이메일인지 화면이 알려주면 누가 사는지 떠볼 수 있어, 항상 같은 문구를 보여준다. */}
        <Text color="secondary">메일이 오지 않으면 스팸함을 확인해 주세요. 이미 가입한 이메일이면 메일이 가지 않으니 로그인하거나 비밀번호를 재설정해 주세요.</Text>
        <VStack gap={2}>
          {confirmEmail && <Button label="인증했어요 (초안)" variant="primary" size="lg" width="100%" onClick={() => act(confirmEmail)} />}
          <Button label="메일 다시 받기" size="lg" width="100%" clickAction={async () => void (await act(() => resendEmail(email), '메일을 다시 보냈습니다.'))} />
          <Button label="로그인 화면으로" variant="ghost" size="lg" width="100%" onClick={() => act(signOut)} />
        </VStack>
      </VStack>
    </AuthCard>
  )
}
