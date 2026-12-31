import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useRef, useState } from 'react'
import { hasLinkError } from '../../lib/supabase'
import { ApiError } from '../../api/ApiError'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { AuthCard } from './AuthCard'
import { QuickFieldInputs } from './QuickFields'
import { useQuickFields } from './useQuickFields'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const QUICK_AUTH_ERROR = '동·호수, 카페 닉네임과 간편번호를 확인해 주세요. 가입 신청 중이라면 승인 후 다시 시도해 주세요.'
const EMAIL_AUTH_ERROR = '이메일과 비밀번호를 확인해 주세요. 비밀번호가 기억나지 않으면 재설정해 주세요.'

export function LoginPage() {
  // 만료된 메일 링크를 누른 사람은 이메일로 가입한 사람이다.
  const [tab, setTab] = useState(hasLinkError ? 'email' : 'quick')
  return (
    <AuthCard
      title="로그인"
      description="승인된 입주민만 이용할 수 있습니다."
      footer={
        <Text>
          처음이신가요?{' '}
          <Link href={paths.signup} hasUnderline>
            가입 신청
          </Link>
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
  const { check, fieldProps } = useQuickFields(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const submittingRef = useRef(false)

  const submit = async () => {
    if (submittingRef.current) return
    setError('')
    const input = check()
    if (!input) return
    submittingRef.current = true
    setIsLoading(true)
    try {
      await quickSignIn(input)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'unavailable' ? cause.message : QUICK_AUTH_ERROR)
      submittingRef.current = false
      setIsLoading(false)
    }
  }

  return (
    <FormLayout defaultOptionality="required">
      <QuickFieldInputs {...fieldProps} onEnter={submit} />
      {error && <Banner status="error" role="alert" title={error} />}
      <Button label="로그인" variant="primary" size="lg" width="100%" isLoading={isLoading} onClick={submit} />
      <Collapsible trigger={<Text color="accent" className="standalone-link">간편번호를 잊었어요</Text>} defaultIsOpen={false}>
        <Text color="secondary">
          같은 동·호수와 카페 닉네임으로{' '}
          <Link href={paths.signupQuick} hasUnderline>
            빠른 가입을 다시 신청
          </Link>
          해 주세요. 승인되면 간편번호가 바뀌고 기존 기기에서는 로그아웃됩니다. 하자 글은 그대로 유지됩니다.
        </Text>
      </Collapsible>
    </FormLayout>
  )
}

function EmailLogin() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [authError, setAuthError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)

  const submit = async () => {
    if (submittingRef.current) return
    const trimmedEmail = email.trim()
    const nextEmailError = !trimmedEmail
      ? '이메일을 입력해 주세요.'
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? 'name@example.com처럼 이메일 주소를 입력해 주세요.'
        : ''
    const nextPasswordError = !password ? '비밀번호를 입력해 주세요.' : ''
    if (nextEmailError || nextPasswordError) {
      setEmailError(nextEmailError)
      setPasswordError(nextPasswordError)
      setAuthError('')
      if (nextEmailError) emailRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }
    setEmailError('')
    setPasswordError('')
    setAuthError('')
    submittingRef.current = true
    setIsLoading(true)
    try {
      await signIn(trimmedEmail, password)
    } catch (cause) {
      // 이메일이 있는지 없는지 구분해서 알려주지 않는다. 잠금·통신 오류는 그대로 보여준다.
      setAuthError(cause instanceof ApiError && cause.code === 'unavailable' ? cause.message : EMAIL_AUTH_ERROR)
      submittingRef.current = false
      setIsLoading(false)
    }
  }

  return (
    <VStack gap={4}>
      {hasLinkError && (
        <Banner status="warning" title="메일의 링크가 만료됐거나 이미 쓴 링크입니다" description="아래 '비밀번호를 잊었어요'에서 새 링크를 받을 수 있습니다." />
      )}
      <TextInput
        ref={emailRef}
        label="이메일"
        htmlName="email"
        type="email"
        size="lg"
        autoComplete="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
          if (emailError) setEmailError('')
        }}
        onEnter={submit}
        status={emailError ? { type: 'error', message: emailError } : undefined}
      />
      <TextInput
        ref={passwordRef}
        label="비밀번호"
        htmlName="password"
        type="password"
        size="lg"
        autoComplete="current-password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          if (passwordError) setPasswordError('')
        }}
        onEnter={submit}
        status={passwordError ? { type: 'error', message: passwordError } : undefined}
      />
      {authError && <Banner status="error" role="alert" title={authError} />}
      <Button label="로그인" variant="primary" size="lg" width="100%" isLoading={isLoading} onClick={submit} />
      <VStack hAlign="center">
        <Link href={paths.resetPassword} className="standalone-link">
          비밀번호를 잊었어요
        </Link>
      </VStack>
    </VStack>
  )
}
