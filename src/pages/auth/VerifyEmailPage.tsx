import { Button } from '@astryxdesign/core/Button'
import { VStack } from '@astryxdesign/core/Stack'
import { useAuth } from '../../api/context'
import { useSession } from '../../auth/SessionContext'
import { useAction } from '../../components/useAction'
import { AuthCard } from './AuthCard'

export function VerifyEmailPage() {
  const session = useSession()
  const { confirmEmail, signOut } = useAuth()
  const act = useAction()
  const email = session.status === 'signedIn' ? session.email : ''
  return (
    <AuthCard title="이메일을 인증해 주세요" description={`${email}로 보낸 메일의 링크를 눌러 주세요. 인증을 마쳐야 관리자에게 신청이 전달됩니다.`}>
      <VStack gap={2}>
        <Button label="인증했어요" variant="primary" size="lg" width="100%" onClick={() => act(confirmEmail)} />
        <Button label="로그아웃" variant="ghost" size="lg" width="100%" onClick={() => act(signOut)} />
      </VStack>
    </AuthCard>
  )
}
