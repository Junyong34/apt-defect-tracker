import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useAction } from '../../components/useAction'
import { AuthCard } from './AuthCard'

export function ResetPasswordPage() {
  const { resetPassword } = useAuth()
  const act = useAction()
  const [email, setEmail] = useState('')
  const [isSent, setIsSent] = useState(false)
  const submit = async () => {
    if (email && (await act(() => resetPassword(email)))) setIsSent(true)
  }
  return (
    <AuthCard title="비밀번호 재설정" description="가입한 이메일로 재설정 링크를 보냅니다." footer={<Link href={paths.login}>로그인으로 돌아가기</Link>}>
      <VStack gap={4}>
        {/* 가입 여부가 드러나지 않도록 항상 같은 문구를 보여준다. */}
        {isSent && <Banner status="success" title="메일을 확인해 주세요" description="가입된 이메일이라면 몇 분 안에 링크가 도착합니다." />}
        <TextInput label="이메일" type="email" size="lg" autoComplete="email" value={email} onChange={setEmail} onEnter={submit} />
        <Button label="링크 보내기" variant="primary" size="lg" width="100%" onClick={submit} />
      </VStack>
    </AuthCard>
  )
}
