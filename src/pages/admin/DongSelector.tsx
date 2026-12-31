import { Selector } from '@astryxdesign/core/Selector'

/** value가 빈 문자열이면 모든 동 */
export function DongSelector({ dongs, value, onChange }: { dongs: number[]; value: string; onChange: (value: string | null) => void }) {
  return (
    <Selector
      label="동"
      isLabelHidden
      hasClear
      placeholder="모든 동"
      width={140}
      options={dongs.map((dong) => ({ value: String(dong), label: `${dong}동` }))}
      value={value || null}
      onChange={onChange}
    />
  )
}
