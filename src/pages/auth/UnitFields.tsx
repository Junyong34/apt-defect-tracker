import { Grid } from '@astryxdesign/core/Grid'
import { Selector } from '@astryxdesign/core/Selector'
import { TextInput } from '@astryxdesign/core/TextInput'
import { PLAN_TYPES } from '../../domain/types'
import type { UnitDraft } from './unitDraft'

const UNKNOWN = 'unknown'

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 4)

export function UnitFields({ value, onChange, showErrors }: { value: UnitDraft; onChange: (value: UnitDraft) => void; showErrors: boolean }) {
  const required = (filled: string, message: string) => (showErrors && !filled ? ({ type: 'error', message } as const) : undefined)
  return (
    <>
      <Grid columns={2} gap={3}>
        <TextInput
          label="동"
          isRequired
          size="lg"
          inputMode="numeric"
          placeholder="101"
          value={value.dong}
          onChange={(dong) => onChange({ ...value, dong: digits(dong) })}
          status={required(value.dong, '동을 적어 주세요.')}
        />
        <TextInput
          label="호"
          isRequired
          size="lg"
          inputMode="numeric"
          placeholder="1203"
          value={value.ho}
          onChange={(ho) => onChange({ ...value, ho: digits(ho) })}
          status={required(value.ho, '호를 적어 주세요.')}
        />
      </Grid>
      <Selector
        label="평면 타입"
        description="계약서나 입주 안내문에 적혀 있습니다."
        isRequired
        size="lg"
        presentation="adaptive"
        placeholder="타입 고르기"
        options={[...PLAN_TYPES.map((type) => ({ value: type, label: type })), { value: UNKNOWN, label: '잘 모르겠어요' }]}
        value={value.planType || undefined}
        onChange={(planType) => onChange({ ...value, planType: planType ?? '' })}
        status={required(value.planType, "타입을 고르거나 '잘 모르겠어요'를 골라 주세요.")}
      />
    </>
  )
}
