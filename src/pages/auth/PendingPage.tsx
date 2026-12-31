import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useAuth, useQuery } from '../../api/context'
import { QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { orientationLabel, shortDate, unitName } from '../../domain/format'
import { AuthCard } from './AuthCard'
import { DirectionStep, UnitFlow } from './UnitFlow'

const titles = {
  pending: '관리자 승인을 기다리는 중입니다',
  rejected: '동·호수를 다시 신청해 주세요',
  suspended: '이용이 정지된 계정입니다',
  approved: '승인되었습니다',
}

export function PendingPage() {
  const { signOut } = useAuth()
  const act = useAction()
  const query = useQuery('pending', (api) => api.me())
  const api = useApi()
  const [isEditing, setIsEditing] = useState(false)
  const [isSkipped, setIsSkipped] = useState(false)
  const approval = query.data?.approval ?? 'pending'
  const isAsking = approval === 'rejected' || (approval === 'pending' && (isEditing || query.data?.unitRequest === null))
  const request = query.data?.unitRequest
  // 가입할 때는 도면을 보여주지 않으므로 이메일 인증을 마친 여기서 방향을 묻는다.
  const isPicking = approval === 'pending' && !isAsking && !isSkipped && request?.mirrored === null

  return (
    <AuthCard title={isPicking || (approval === 'pending' && isAsking) ? '우리 집을 확인해 주세요' : titles[approval]} maxWidth={720}>
      <QueryView query={query}>
        {(me) => (
          <VStack gap={5}>
            {me.reason && <Banner status="warning" title={approval === 'suspended' ? '정지 사유' : '관리자가 남긴 사유'} description={me.reason} />}
            {approval === 'pending' && me.unitRequest && !isAsking && !isPicking && (
              <>
                <MetadataList>
                  <MetadataListItem label="신청한 호수">{unitName(me.unitRequest)}</MetadataListItem>
                  <MetadataListItem label="평면 타입">{`${me.unitRequest.planType ?? '타입 모름'} · ${orientationLabel(me.unitRequest.mirrored)}`}</MetadataListItem>
                  <MetadataListItem label="이름과 관계">{`${me.name} (${me.relation})`}</MetadataListItem>
                  <MetadataListItem label="신청일">{shortDate(me.requestedOn)}</MetadataListItem>
                </MetadataList>
                <HStack>
                  <Button label="동·호수나 도면 고치기" onClick={() => setIsEditing(true)} />
                </HStack>
              </>
            )}
            {approval === 'rejected' && <Text weight="semibold">동·호수를 고쳐 다시 신청할 수 있습니다.</Text>}
            {isPicking && request && (
              <DirectionStep
                planType={request.planType}
                onSubmit={async (mirrored) => {
                  if (mirrored === null) setIsSkipped(true)
                  else if (await act(() => api.requestUnit({ ...request, mirrored }), '관리자에게 전달했습니다.')) query.reload()
                }}
              />
            )}
            {isAsking && (
              <UnitFlow
                onDone={() => {
                  setIsEditing(false)
                  query.reload()
                }}
              />
            )}
            {approval === 'suspended' && <Text>오류라고 생각하면 관리자에게 문의해 주세요. 등록한 하자는 지워지지 않습니다.</Text>}
          </VStack>
        )}
      </QueryView>
      <Button label="로그아웃" variant="ghost" onClick={() => act(signOut)} />
    </AuthCard>
  )
}
