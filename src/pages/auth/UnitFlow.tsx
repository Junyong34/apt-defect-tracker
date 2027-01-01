import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Grid } from '@astryxdesign/core/Grid'
import { SelectableCard } from '@astryxdesign/core/SelectableCard'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useFunnel } from '@use-funnel/react-router'
import { useState } from 'react'
import { ApiError } from '../../api/ApiError'
import { useApi, useQuery } from '../../api/context'
import { FloorPlan } from '../../components/FloorPlan'
import { QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { orientationLabel, unitName } from '../../domain/format'
import { PLAN_TYPES, type PlanType, type UnitLabel, type UnitRequest } from '../../domain/types'

export type Found = UnitLabel & { tableType: PlanType | null }
type Steps = {
  address: Partial<Found>
  type: Found
  direction: Found & { planType: PlanType | null }
}

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 4)

export function AddressStep({ initial, onNext }: { initial: Partial<UnitLabel>; onNext: (found: Found) => void }) {
  const api = useApi()
  const [dong, setDong] = useState(String(initial.dong ?? ''))
  const [ho, setHo] = useState(String(initial.ho ?? ''))
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const next = async () => {
    if (!dong || !ho) return setError('동과 호를 모두 적어 주세요.')
    const address = { dong: Number(dong), ho: Number(ho) }
    setIsLoading(true)
    try {
      const { planType } = await api.lookupUnit(address)
      onNext({ ...address, tableType: planType })
    } catch (cause) {
      const isMissing = cause instanceof ApiError && cause.code === 'not_found'
      setError(isMissing ? `${unitName(address)}는 단지에 없는 호수입니다. 다시 확인해 주세요.` : '확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
      setIsLoading(false)
    }
  }

  return (
    <FormLayout defaultOptionality="required">
      <Heading level={2}>몇 동 몇 호인가요?</Heading>
      <Grid columns={2} gap={3}>
        <TextInput label="동" size="lg" inputMode="numeric" value={dong} onChange={(value) => setDong(digits(value))} />
        <TextInput label="호" size="lg" inputMode="numeric" value={ho} onChange={(value) => setHo(digits(value))} />
      </Grid>
      {error && <Banner status="error" title={error} />}
      <Button label="다음" variant="primary" size="lg" width="100%" isLoading={isLoading} onClick={next} />
    </FormLayout>
  )
}

export function TypeStep({ found, onNext }: { found: Found; onNext: (planType: PlanType | null) => void }) {
  const { tableType } = found
  const [isOther, setIsOther] = useState(tableType === null)
  const [picked, setPicked] = useState<PlanType | null>(null)
  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Heading level={2}>
          {tableType ? `${unitName(found)}는 ${tableType} 타입으로 나와요. 맞나요?` : `${unitName(found)}의 평면 타입을 골라 주세요`}
        </Heading>
        <Text color="secondary">계약서에 적힌 타입과 같은지 봐 주세요.</Text>
      </VStack>
      {isOther ? (
        <VStack gap={3}>
          <Selector
            label="계약서에 적힌 타입"
            size="lg"
            presentation="adaptive"
            placeholder="타입 고르기"
            options={PLAN_TYPES.filter((type) => type !== tableType)}
            value={picked ?? undefined}
            onChange={(value) => setPicked(PLAN_TYPES.find((type) => type === value) ?? null)}
          />
          <Text type="supporting">다르게 고르면 관리자가 확인한 뒤에 정해집니다.</Text>
          <Button label="이 타입으로 계속" variant="primary" size="lg" width="100%" isDisabled={!picked} onClick={() => onNext(picked)} />
          {tableType ? (
            <Button label={`${tableType}가 맞아요`} variant="ghost" size="lg" width="100%" onClick={() => onNext(tableType)} />
          ) : (
            <Button label="잘 모르겠어요" variant="ghost" size="lg" width="100%" onClick={() => onNext(null)} />
          )}
        </VStack>
      ) : (
        <VStack gap={2}>
          <Button label={`네, ${tableType}가 맞아요`} variant="primary" size="lg" width="100%" onClick={() => onNext(tableType)} />
          <Button label="아니요, 다른 타입이에요" size="lg" width="100%" onClick={() => setIsOther(true)} />
        </VStack>
      )}
    </VStack>
  )
}

type DirectionProps = {
  planType: PlanType | null
  /** 이미 정한 방향을 바꿀 때만 준다. 추정한 방향을 미리 골라 두면 확인 없이 누르게 된다. */
  current?: boolean
  submitLabel?: string
  /** null이면 모르겠다는 단추를 없앤다. */
  unsureLabel?: string | null
  /** wasShown이 거짓이면 보여줄 도면이 없어 묻지 못한 것이다. */
  onSubmit: (mirrored: boolean | null, wasShown: boolean) => Promise<void>
}

export function DirectionStep({ planType, current, submitLabel = '이 도면으로 신청', unsureLabel = '잘 모르겠어요. 관리자에게 맡길게요', onSubmit }: DirectionProps) {
  const query = useQuery(`direction-${planType}`, async (api) => ({ plan: planType ? await api.floorplan(planType) : null }))
  const [picked, setPicked] = useState<boolean | null>(current ?? null)
  return (
    <QueryView query={query}>
      {({ plan }) =>
        plan ? (
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={2}>우리 집과 같은 도면은 어느 쪽인가요?</Heading>
              <Text color="secondary">같은 {planType}라도 라인에 따라 좌우가 반대입니다. 현관에서 들어왔을 때 거실이 어느 쪽인지 떠올려 보세요.</Text>
            </VStack>
            <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
              {[false, true].map((mirrored) => (
                <SelectableCard
                  key={String(mirrored)}
                  label={orientationLabel(mirrored)}
                  isSelected={picked === mirrored}
                  onChange={() => setPicked(mirrored)}
                  padding={2}
                >
                  <VStack gap={2}>
                    <FloorPlan plan={plan} mirrored={mirrored} label={`${orientationLabel(mirrored)} 도면`} />
                    <Text>{orientationLabel(mirrored)}</Text>
                  </VStack>
                </SelectableCard>
              ))}
            </Grid>
            <Button label={submitLabel} variant="primary" size="lg" width="100%" isDisabled={picked === null || picked === current} clickAction={() => onSubmit(picked, true)} />
            {unsureLabel && <Button label={unsureLabel} variant="ghost" size="lg" width="100%" clickAction={() => onSubmit(null, true)} />}
          </VStack>
        ) : (
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={2}>도면은 관리자가 확인합니다</Heading>
              <Text color="secondary">{planType ? `${planType} 도면을 지금은 보여드릴 수 없습니다.` : '평면 타입을 모르면 도면을 고를 수 없습니다.'}{unsureLabel && ' 이대로 신청해도 됩니다.'}</Text>
            </VStack>
            {unsureLabel && <Button label="신청하기" variant="primary" size="lg" width="100%" clickAction={() => onSubmit(null, false)} />}
          </VStack>
        )
      }
    </QueryView>
  )
}

/** 로그인한 사람이 다시 신청하거나 호수를 바꿀 때. 동·호수, 타입 확인, 도면 방향을 이어서 묻는다. */
export function UnitFlow({ onDone }: { onDone: (wasDirectionAsked: boolean) => void }) {
  const api = useApi()
  const act = useAction()
  const funnel = useFunnel<Steps>({ id: 'unit', initial: { step: 'address', context: {} }, disableCleanup: true })

  const submit = async (request: UnitRequest, wasDirectionAsked: boolean) => {
    if (!(await act(() => api.requestUnit(request), '관리자에게 승인을 요청했습니다.'))) return
    if (funnel.index > 0) funnel.history.go(-funnel.index)
    onDone(wasDirectionAsked)
  }

  return (
    <VStack gap={3}>
      {funnel.step === 'address' && <AddressStep initial={funnel.context} onNext={(found) => funnel.history.push('type', found)} />}
      {funnel.step === 'type' && (
        <TypeStep found={funnel.context} onNext={(planType) => funnel.history.push('direction', { ...funnel.context, planType })} />
      )}
      {funnel.step === 'direction' && (
        <DirectionStep
          planType={funnel.context.planType}
          onSubmit={(mirrored, wasShown) => {
            const { dong, ho, planType } = funnel.context
            return submit({ dong, ho, planType, mirrored }, wasShown)
          }}
        />
      )}
      {funnel.index > 0 && (
        <HStack>
          <Button className="flush-start" label="이전" variant="ghost" onClick={() => funnel.history.back()} />
        </HStack>
      )}
    </VStack>
  )
}
