import { Button } from '@astryxdesign/core/Button'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useAction } from '../../components/useAction'
import { AgreementField } from './AgreementField'
import { AuthCard } from './AuthCard'
import { QuickFieldInputs } from './QuickFields'
import { useQuickFields } from './useQuickFields'

export function QuickSignupPage() {
  const { quickSignUp } = useAuth()
  const act = useAction()
  const { check, fieldProps } = useQuickFields(true)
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
        <QuickFieldInputs {...fieldProps} onEnter={submit} />
        <AgreementField joinInfo="카페 닉네임, 동·호수, 신청번호" value={isAgreed} onChange={setIsAgreed} isMissing={isTried && !isAgreed} />
        <Button label="신청하기" variant="primary" size="lg" width="100%" clickAction={submit} />
      </FormLayout>
    </AuthCard>
  )
}
