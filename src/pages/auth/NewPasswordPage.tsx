import { Button } from '@astryxdesign/core/Button'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useSession } from '../../auth/SessionContext'
import { useAction } from '../../components/useAction'
import { AuthCard } from './AuthCard'

/** Supabase의 최소 길이 설정과 같아야 한다. */
const MIN_PASSWORD = 10

/** 가입 메일과 재설정 메일의 링크가 모두 여기로 온다. */
export function NewPasswordPage() {
  const session = useSession()
  const { setPassword: save } = useAuth()
  const navigate = useNavigate()
  const act = useAction()
  const [password, setPassword] = useState('')
  const [isTried, setIsTried] = useState(false)
  const isShort = password.length < MIN_PASSWORD

  const submit = async () => {
    setIsTried(true)
    if (isShort) return
    // 홈은 승인 전이면 승인 대기 화면으로 넘어간다.
    if (await act(() => save(password), '비밀번호를 저장했습니다.')) navigate(paths.home, { replace: true })
  }

  return (
    <AuthCard title="비밀번호를 정해 주세요" description={session.status === 'signedIn' ? `${session.email}로 로그인할 때 씁니다.` : undefined}>
      <FormLayout defaultOptionality="required">
        <TextInput
          label="새 비밀번호"
          type="password"
          size="lg"
          autoComplete="new-password"
          description={`${MIN_PASSWORD}자 이상, 다른 사이트에서 쓰지 않는 것으로`}
          value={password}
          onChange={setPassword}
          status={isTried && isShort ? { type: 'error', message: `비밀번호는 ${MIN_PASSWORD}자 이상이어야 합니다.` } : undefined}
        />
        <Button label="저장" variant="primary" size="lg" width="100%" clickAction={submit} />
      </FormLayout>
    </AuthCard>
  )
}
