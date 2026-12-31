import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { hasLinkError } from '../../lib/supabase'
import { ApiError } from '../../api/ApiError'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { AuthCard } from './AuthCard'
import { useQuickFields } from './QuickFields'

export function LoginPage() {
  // 만료된 메일 링크를 누른 사람은 이메일로 가입한 사람이다.
  const [tab, setTab] = useState(hasLinkError ? 'email' : 'quick')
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
        <TabList value={tab} onChange={setTab} layout="fill" hasDivider>
          <Tab value="quick" label="카페 닉네임" />
          <Tab value="email" label="이메일" />
        </TabList>
        {tab === 'quick' ? <QuickLogin /> : <EmailLogin />}
      </VStack>
    </AuthCard>
  )
}

function QuickLogin() {
  const { quickSignIn } = useAuth()
  const { check, fields } = useQuickFields(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const submit = async () => {
    setError('')
    const input = check()
    if (!input || isLoading) return
    setIsLoading(true)
    try {
      await quickSignIn(input)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      setIsLoading(false)
    }
  }

  return (
    <FormLayout defaultOptionality="required">
      {fields(submit)}
      {error && <Banner status="error" title={error} />}
      <Button label="로그인" variant="primary" size="lg" width="100%" isLoading={isLoading} onClick={submit} />
      <Text color="secondary">
        간편번호를 잊었다면 같은 동·호수와 닉네임으로 <Link href={paths.signupQuick}>빠른 가입을 다시 신청</Link>해 주세요. 승인되면 새 번호로 바뀌고 하자 글은 그대로 있습니다.
      </Text>
    </FormLayout>
  )
}

function EmailLogin() {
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
  )
}
