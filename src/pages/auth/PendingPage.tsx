import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Grid } from '@astryxdesign/core/Grid'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { SelectableCard } from '@astryxdesign/core/SelectableCard'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useAuth, useQuery } from '../../api/context'
import type { Me } from '../../api/types'
import { FloorPlan } from '../../components/FloorPlan'
import { QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { shortDate, unitName } from '../../domain/format'
import type { Floorplan } from '../../domain/types'
import { AuthCard } from './AuthCard'
import { emptyUnit, isUnitFilled, toUnitRequest } from './unitDraft'
import { UnitFields } from './UnitFields'

const titles = {
  pending: '관리자 승인을 기다리는 중입니다',
  rejected: '가입이 승인되지 않았습니다',
  suspended: '이용이 정지된 계정입니다',
  approved: '승인되었습니다',
}

function OrientationPicker({ me, plan, onChanged }: { me: Me; plan: Floorplan; onChanged: () => void }) {
  const api = useApi()
  const act = useAction()
  const current = me.unitRequest?.mirrored ?? null
  const choose = async (mirrored: boolean) => {
    if (await act(() => api.setMyPlan({ planType: me.unitRequest!.planType, mirrored }))) onChanged()
  }
  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Heading level={2}>우리 집과 같은 방향은 어느 쪽인가요?</Heading>
        <Text color="secondary">현관으로 들어왔을 때와 같은 도면을 골라 주세요. 관리자가 한 번 더 확인합니다.</Text>
      </VStack>
      <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
        {[false, true].map((mirrored) => (
          <SelectableCard
            key={String(mirrored)}
            label={mirrored ? '좌우가 바뀐 방향' : '기본 방향'}
            isSelected={current === mirrored}
            onChange={() => choose(mirrored)}
            padding={2}
          >
            <FloorPlan plan={plan} mirrored={mirrored} label={mirrored ? '좌우가 바뀐 도면' : '기본 방향 도면'} />
          </SelectableCard>
        ))}
      </Grid>
    </VStack>
  )
}

function ReapplyForm({ onDone }: { onDone: () => void }) {
  const api = useApi()
  const act = useAction()
  const [unit, setUnit] = useState(emptyUnit)
  const [isTried, setIsTried] = useState(false)
  const submit = async () => {
    setIsTried(true)
    if (isUnitFilled(unit) && (await act(() => api.requestUnit(toUnitRequest(unit)), '다시 신청했습니다.'))) onDone()
  }
  return (
    <FormLayout defaultOptionality="required">
      <Heading level={2}>동·호수를 고쳐 다시 신청하기</Heading>
      <UnitFields value={unit} onChange={setUnit} showErrors={isTried} />
      <Button label="다시 신청" variant="primary" size="lg" onClick={submit} />
    </FormLayout>
  )
}

export function PendingPage() {
  const { signOut } = useAuth()
  const act = useAction()
  const query = useQuery('pending', async (api) => {
    const me = await api.me()
    const planType = me.unitRequest?.planType
    return { me, plan: planType ? await api.floorplan(planType) : null }
  })
  const approval = query.data?.me.approval ?? 'pending'

  return (
    <AuthCard title={titles[approval]} maxWidth={720}>
      <QueryView query={query}>
        {({ me, plan }) => (
          <VStack gap={5}>
            {me.reason && <Banner status="warning" title={approval === 'suspended' ? '정지 사유' : '반려 사유'} description={me.reason} />}
            {approval === 'pending' && me.unitRequest && (
              <MetadataList>
                <MetadataListItem label="신청한 호수">{unitName(me.unitRequest)}</MetadataListItem>
                <MetadataListItem label="평면 타입">{me.unitRequest.planType ?? '잘 모르겠어요'}</MetadataListItem>
                <MetadataListItem label="이름과 관계">{`${me.name} (${me.relation})`}</MetadataListItem>
                <MetadataListItem label="신청일">{shortDate(me.requestedOn)}</MetadataListItem>
              </MetadataList>
            )}
            {approval === 'pending' && plan && <OrientationPicker me={me} plan={plan} onChanged={query.reload} />}
            {approval === 'rejected' && <ReapplyForm onDone={query.reload} />}
            {approval === 'suspended' && <Text>오류라고 생각하면 관리자에게 문의해 주세요. 등록한 하자는 지워지지 않습니다.</Text>}
          </VStack>
        )}
      </QueryView>
      <Button label="로그아웃" variant="ghost" onClick={() => act(signOut)} />
    </AuthCard>
  )
}
