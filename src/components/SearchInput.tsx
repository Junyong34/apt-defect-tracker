import { TextInput } from '@astryxdesign/core/TextInput'
import { useEffect, useEffectEvent, useState, type ComponentProps } from 'react'

const WAIT_MS = 300
/** 서버가 받는 길이 */
const MAX_LENGTH = 100

type Props = Pick<ComponentProps<typeof TextInput>, 'placeholder' | 'width' | 'inputMode'> & { label?: string; value: string; onChange: (value: string) => void }

/** 서버에 묻는 검색 칸. 한 글자마다 묻지 않도록 입력이 잠깐 멈추면 알린다. */
export function SearchInput({ label = '검색', value, onChange, ...props }: Props) {
  const [text, setText] = useState(value)
  const [seen, setSeen] = useState(value)
  const [sent, setSent] = useState(value)
  // 메뉴를 다시 누르는 등 밖에서 검색어가 바뀐 때만 따라간다. 내가 알린 값이 돌아온 것이면 그사이 더 친 글자를 지우지 않는다.
  if (value !== seen) {
    setSeen(value)
    if (value !== sent) {
      setSent(value)
      setText(value)
    }
  }
  const send = useEffectEvent(() => {
    if (text === sent) return
    setSent(text)
    onChange(text)
  })
  useEffect(() => {
    const timer = setTimeout(send, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text])
  return <TextInput label={label} isLabelHidden type="search" startIcon="search" hasClear value={text} onChange={(next) => setText(next.slice(0, MAX_LENGTH))} {...props} />
}
