import { Grid } from '@astryxdesign/core/Grid'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import type { QuickInput } from '../../domain/types'
import { isWeakPin } from '../../domain/validate'

const digits = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

/** 빠른 가입과 간편번호 로그인이 함께 쓰는 칸. 번호는 주소나 방문 기록에 남기지 않는다. */
export function useQuickFields(isNew: boolean) {
  const [dong, setDong] = useState('')
  const [ho, setHo] = useState('')
  const [nickname, setNickname] = useState('')
  const [pin, setPin] = useState('')
  const [isTried, setIsTried] = useState(false)

  const input: QuickInput = { dong: Number(dong), ho: Number(ho), nickname: nickname.trim(), pin }
  const problems = {
    dong: input.dong ? '' : '동을 적어 주세요.',
    ho: input.ho ? '' : '호를 적어 주세요.',
    nickname: !input.nickname ? '카페 닉네임을 적어 주세요.' : input.nickname.length > 20 ? '20자까지 쓸 수 있습니다.' : '',
    pin: pin.length !== 6 ? '숫자 6자리를 적어 주세요.' : isNew && isWeakPin(pin, input) ? '남이 맞히기 쉬운 번호입니다. 다른 번호로 정해 주세요.' : '',
  }
  const statusOf = (key: keyof typeof problems) => (isTried && problems[key] ? ({ type: 'error', message: problems[key] } as const) : undefined)

  return {
    /** 고칠 것이 있으면 칸에 표시하고 null을 돌려준다. */
    check: (): QuickInput | null => {
      setIsTried(true)
      return Object.values(problems).some(Boolean) ? null : input
    },
    fields: (onEnter: () => void) => (
      <>
        <Grid columns={2} gap={3}>
          <TextInput label="동" size="lg" inputMode="numeric" value={dong} onChange={(value) => setDong(digits(value, 4))} status={statusOf('dong')} />
          <TextInput label="호" size="lg" inputMode="numeric" value={ho} onChange={(value) => setHo(digits(value, 4))} status={statusOf('ho')} />
        </Grid>
        <TextInput
          label="카페 닉네임"
          size="lg"
          autoComplete="off"
          description={isNew ? '카페에서 쓰는 그대로 적어 주세요.' : undefined}
          value={nickname}
          onChange={setNickname}
          status={statusOf('nickname')}
        />
        <TextInput
          label="간편번호 6자리"
          // 처음 정할 때는 잘못 누른 것을 알아볼 수 있게 그대로 보여준다.
          type={isNew ? 'text' : 'password'}
          size="lg"
          inputMode="numeric"
          autoComplete="off"
          description={isNew ? '다른 기기에서 로그인할 때 씁니다. 생일이나 전화번호는 피해 주세요.' : undefined}
          value={pin}
          onChange={(value) => setPin(digits(value, 6))}
          onEnter={onEnter}
          status={statusOf('pin')}
        />
      </>
    ),
  }
}
