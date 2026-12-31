import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
import { HStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useFunnel } from '@use-funnel/react-router'
import { useState } from 'react'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useAction } from '../../components/useAction'
import { unitName } from '../../domain/format'
import { RELATIONS, type PlanType, type Relation, type UnitRequest } from '../../domain/types'
import { AuthCard } from './AuthCard'
import { AddressStep, TypeStep, type Found } from './UnitFlow'

const MIN_PASSWORD = 10

type Steps = {
  address: Partial<Found>
  type: Found
  account: Found & { planType: PlanType | null }
}

/** 동·호수, 타입 확인, 계정 순서로 묻는다. 도면은 이메일 인증 뒤에만 보여준다. */
export function SignupPage() {
  const funnel = useFunnel<Steps>({ id: 'signup', initial: { step: 'address', context: {} }, disableCleanup: true })
  return (
    <AuthCard
      title="가입 신청"
      description="이메일을 인증하면 우리 집 도면을 고르고, 관리자가 확인한 뒤 승인합니다."
      maxWidth={480}
      footer={
        <Text>
          이미 가입했나요? <Link href={paths.login}>로그인</Link>
        </Text>
      }
    >
      {funnel.step === 'address' && <AddressStep initial={funnel.context} onNext={(found) => funnel.history.push('type', found)} />}
      {funnel.step === 'type' && (
        <TypeStep found={funnel.context} onNext={(planType) => funnel.history.push('account', { ...funnel.context, planType })} />
      )}
      {funnel.step === 'account' && (
        <AccountStep unit={{ dong: funnel.context.dong, ho: funnel.context.ho, planType: funnel.context.planType, mirrored: null }} />
      )}
      {funnel.index > 0 && (
        <HStack>
          <Button label="이전" variant="ghost" onClick={() => funnel.history.back()} />
        </HStack>
      )}
    </AuthCard>
  )
}

/** 비밀번호가 방문 기록에 남지 않도록 이 단계의 값은 퍼널에 넣지 않는다. */
function AccountStep({ unit }: { unit: UnitRequest }) {
  const { signUp } = useAuth()
  const act = useAction()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [relation, setRelation] = useState<Relation>('소유자')
  const [isAgreed, setIsAgreed] = useState(false)
  const [isTried, setIsTried] = useState(false)

  const problems = {
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? '' : '이메일 주소를 확인해 주세요.',
    password: password.length >= MIN_PASSWORD ? '' : `비밀번호는 ${MIN_PASSWORD}자 이상이어야 합니다.`,
    name: name.trim() ? '' : '이름을 적어 주세요.',
    agreed: isAgreed ? '' : '동의해야 신청할 수 있습니다.',
  }
  const statusOf = (key: keyof typeof problems) =>
    isTried && problems[key] ? ({ type: 'error', message: problems[key] } as const) : undefined

  const submit = async () => {
    setIsTried(true)
    if (Object.values(problems).some(Boolean)) return
    await act(() => signUp({ email, password, name: name.trim(), relation, unit }))
  }

  return (
    <FormLayout defaultOptionality="required">
      <Heading level={2}>{`${unitName(unit)}, ${unit.planType ?? '타입 모름'}`}</Heading>
      <TextInput label="이메일" type="email" size="lg" autoComplete="email" value={email} onChange={setEmail} status={statusOf('email')} />
      <TextInput
        label="비밀번호"
        type="password"
        size="lg"
        autoComplete="new-password"
        description={`${MIN_PASSWORD}자 이상, 다른 사이트에서 쓰지 않는 것으로`}
        value={password}
        onChange={setPassword}
        status={statusOf('password')}
      />
      <TextInput
        label="이름"
        size="lg"
        autoComplete="name"
        description="입주자 명부와 대조합니다."
        value={name}
        onChange={setName}
        status={statusOf('name')}
      />
      <RadioList
        label="관계"
        description="승인할 때 참고만 하며 권한은 모두 같습니다."
        orientation="horizontal"
        controlStyle={{ flexWrap: 'wrap' }}
        value={relation}
        onChange={(value: string) => setRelation(RELATIONS.find((r) => r === value) ?? '소유자')}
      >
        {RELATIONS.map((option) => (
          <RadioListItem key={option} value={option} label={<Text textWrap="nowrap">{option}</Text>} />
        ))}
      </RadioList>
      <CheckboxInput
        label="관리자가 내 이름과 동·호수를, 최고 관리자가 내가 등록한 하자까지 볼 수 있다는 데 동의합니다"
        description="개인정보 처리 안내는 아직 쓰지 않았습니다."
        value={isAgreed}
        onChange={setIsAgreed}
        status={statusOf('agreed')}
      />
      <Button label="가입 신청" variant="primary" size="lg" width="100%" onClick={submit} />
    </FormLayout>
  )
}
