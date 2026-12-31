import { Grid } from '@astryxdesign/core/Grid'
import { TextInput } from '@astryxdesign/core/TextInput'
import type { QuickFieldProps } from './useQuickFields'

const digits = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

/** 빠른 가입과 간편번호 로그인이 함께 쓰는 칸. 번호는 주소나 방문 기록에 남기지 않는다. */
export function QuickFieldInputs({
  isNew,
  dong,
  ho,
  nickname,
  pin,
  setDong,
  setHo,
  setNickname,
  setPin,
  statusOf,
  refs,
  onEnter,
}: QuickFieldProps & { onEnter: () => void }) {
  return (
    <>
      <Grid columns={2} gap={3}>
        <TextInput
          ref={refs.dong}
          label="동"
          htmlName="dong"
          size="lg"
          inputMode="numeric"
          autoComplete="off"
          value={dong}
          onChange={(value) => setDong(digits(value, 4))}
          onEnter={onEnter}
          status={statusOf('dong')}
        />
        <TextInput
          ref={refs.ho}
          label="호"
          htmlName="ho"
          size="lg"
          inputMode="numeric"
          autoComplete="off"
          value={ho}
          onChange={(value) => setHo(digits(value, 4))}
          onEnter={onEnter}
          status={statusOf('ho')}
        />
      </Grid>
      <TextInput
        ref={refs.nickname}
        label="카페 닉네임"
        htmlName="nickname"
        size="lg"
        autoComplete="off"
        description={isNew ? '카페에서 쓰는 그대로 적어 주세요.' : undefined}
        value={nickname}
        onChange={setNickname}
        onEnter={onEnter}
        status={statusOf('nickname')}
      />
      <TextInput
        ref={refs.pin}
        label="간편번호 6자리"
        htmlName="pin"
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
  )
}
