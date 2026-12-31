import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Link } from '@astryxdesign/core/Link'
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { useAuth } from '../../api/context'
import { paths } from '../../app/paths'
import { useAction } from '../../components/useAction'
import { RELATIONS, type Relation } from '../../domain/types'
import { AuthCard } from './AuthCard'
import { emptyUnit, isUnitFilled, toUnitRequest } from './unitDraft'
import { UnitFields } from './UnitFields'

const MIN_PASSWORD = 10

export function SignupPage() {
  const { signUp } = useAuth()
  const act = useAction()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [unit, setUnit] = useState(emptyUnit)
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
    if (Object.values(problems).some(Boolean) || !isUnitFilled(unit)) return
    await act(() => signUp({ email, password, name: name.trim(), relation, unit: toUnitRequest(unit) }))
  }

  return (
    <AuthCard
      title="가입 신청"
      description="이메일을 인증하면 관리자가 동·호수를 확인하고 승인합니다."
      maxWidth={480}
      footer={
        <Text>
          이미 가입했나요? <Link href={paths.login}>로그인</Link>
        </Text>
      }
    >
      <FormLayout defaultOptionality="required">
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
        <UnitFields value={unit} onChange={setUnit} showErrors={isTried} />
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
          label="관리자가 내 동·호수와 등록한 하자를 볼 수 있다는 데 동의합니다"
          description="개인정보 처리 안내는 아직 쓰지 않았습니다."
          value={isAgreed}
          onChange={setIsAgreed}
          status={statusOf('agreed')}
        />
        <Button label="가입 신청" variant="primary" size="lg" width="100%" onClick={submit} />
      </FormLayout>
    </AuthCard>
  )
}
