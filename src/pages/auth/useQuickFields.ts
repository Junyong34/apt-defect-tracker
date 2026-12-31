import { useRef, useState, type RefObject } from 'react'
import type { QuickInput } from '../../domain/types'
import { isWeakPin } from '../../domain/validate'

export type QuickFieldKey = 'dong' | 'ho' | 'nickname' | 'pin'

export type QuickFieldProps = {
  isNew: boolean
  dong: string
  ho: string
  nickname: string
  pin: string
  setDong: (value: string) => void
  setHo: (value: string) => void
  setNickname: (value: string) => void
  setPin: (value: string) => void
  statusOf: (key: QuickFieldKey) => { readonly type: 'error'; readonly message: string } | undefined
  refs: Record<QuickFieldKey, RefObject<HTMLInputElement | null>>
}

/** 빠른 가입과 간편번호 로그인이 함께 쓰는 상태. 번호는 주소나 방문 기록에 남기지 않는다. */
export function useQuickFields(isNew: boolean) {
  const [dong, setDong] = useState('')
  const [ho, setHo] = useState('')
  const [nickname, setNickname] = useState('')
  const [pin, setPin] = useState('')
  const [isTried, setIsTried] = useState(false)
  const dongRef = useRef<HTMLInputElement>(null)
  const hoRef = useRef<HTMLInputElement>(null)
  const nicknameRef = useRef<HTMLInputElement>(null)
  const pinRef = useRef<HTMLInputElement>(null)

  const input: QuickInput = { dong: Number(dong), ho: Number(ho), nickname: nickname.trim(), pin }
  const problems: Record<QuickFieldKey, string> = {
    dong: input.dong ? '' : '동을 적어 주세요.',
    ho: input.ho ? '' : '호를 적어 주세요.',
    nickname: !input.nickname ? '카페 닉네임을 적어 주세요.' : input.nickname.length > 20 ? '20자까지 쓸 수 있습니다.' : '',
    pin: pin.length !== 6 ? '숫자 6자리를 적어 주세요.' : isNew && isWeakPin(pin, input) ? '남이 맞히기 쉬운 번호입니다. 다른 번호로 정해 주세요.' : '',
  }
  const statusOf = (key: QuickFieldKey) => (isTried && problems[key] ? ({ type: 'error', message: problems[key] } as const) : undefined)

  return {
    /** 고칠 것이 있으면 칸에 표시하고 첫 오류 칸으로 초점을 옮긴 뒤 null을 돌려준다. */
    check: (): QuickInput | null => {
      setIsTried(true)
      const entries: [string, RefObject<HTMLInputElement | null>][] = [
        [problems.dong, dongRef],
        [problems.ho, hoRef],
        [problems.nickname, nicknameRef],
        [problems.pin, pinRef],
      ]
      const firstInvalid = entries.find(([problem]) => Boolean(problem))?.[1]
      if (firstInvalid) {
        firstInvalid.current?.focus()
        return null
      }
      return input
    },
    fieldProps: {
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
      refs: { dong: dongRef, ho: hoRef, nickname: nicknameRef, pin: pinRef },
    } satisfies QuickFieldProps,
  }
}
