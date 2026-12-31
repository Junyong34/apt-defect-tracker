import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useAction } from '../../components/useAction'
import { AuthCard } from './AuthCard'
import { useQuickFields } from './QuickFields'

export function QuickSignupPage() {
  const { quickSignUp } = useAuth()
  const act = useAction()
  const { check, fields } = useQuickFields(true)
  const [isAgreed, setIsAgreed] = useState(false)
  const [isTried, setIsTried] = useState(false)

  const submit = async () => {
    setIsTried(true)
    const input = check()
    // 접수되면 신청번호가 있는 승인 대기 화면으로 넘어간다.
    if (input && isAgreed) await act(() => quickSignUp(input))
  }

  return (
    <AuthCard
      title="빠른 가입"
      description="신청하면 번호가 나옵니다. 그 번호를 카페에 댓글로 남기면 관리자가 확인하고 승인합니다."
      footer={
        <Text>
          이미 승인받았나요? <Link href={paths.login}>로그인</Link>
        </Text>
      }
    >
      <FormLayout defaultOptionality="required">
        {fields(submit)}
        <CheckboxInput
          label="관리자가 내 닉네임과 동·호수를, 최고 관리자가 내가 등록한 하자까지 볼 수 있다는 데 동의합니다"
          value={isAgreed}
          onChange={setIsAgreed}
          status={isTried && !isAgreed ? { type: 'error', message: '동의해야 신청할 수 있습니다.' } : undefined}
        />
        <Button label="신청하기" variant="primary" size="lg" width="100%" clickAction={submit} />
      </FormLayout>
    </AuthCard>
  )
}
