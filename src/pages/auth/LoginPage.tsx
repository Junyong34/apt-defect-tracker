import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { hasLinkError } from '../../lib/supabase'
import { ApiError } from '../../api/ApiError'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { AuthCard } from './AuthCard'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const submit = async () => {
    if (!email || !password) return setError('이메일과 비밀번호를 적어 주세요.')
    setIsLoading(true)
    try {
      await signIn(email, password)
    } catch (cause) {
      // 이메일이 있는지 없는지 구분해서 알려주지 않는다.
      setError(cause instanceof ApiError && cause.code === 'unavailable' ? cause.message : '이메일 또는 비밀번호가 맞지 않습니다.')
      setIsLoading(false)
    }
  }

  return (
    <AuthCard
      title="로그인"
      description="승인된 입주민만 이용할 수 있습니다."
      footer={
        <Text>
          처음이신가요? <Link href={paths.signup}>가입 신청</Link>
        </Text>
      }
    >
      <VStack gap={4}>
        {hasLinkError && (
          <Banner status="warning" title="메일의 링크가 만료됐거나 이미 쓴 링크입니다" description="아래 '비밀번호를 잊었어요'에서 새 링크를 받을 수 있습니다." />
        )}
        <TextInput label="이메일" type="email" size="lg" autoComplete="email" value={email} onChange={setEmail} onEnter={submit} />
        <TextInput
          label="비밀번호"
          type="password"
          size="lg"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          onEnter={submit}
          status={error ? { type: 'error', message: error } : undefined}
        />
        <Button label="로그인" variant="primary" size="lg" width="100%" isLoading={isLoading} onClick={submit} />
        <VStack hAlign="center">
          <Link href={paths.resetPassword}>비밀번호를 잊었어요</Link>
        </VStack>
      </VStack>
    </AuthCard>
  )
}
