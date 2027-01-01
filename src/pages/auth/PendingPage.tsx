import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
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

/** 방향을 관리자에게 맡긴 사람. 다시 로그인할 때마다 묻지 않도록 이 기기에 남긴다. */
const SKIPPED_KEY = 'direction-skipped'

export function PendingPage() {
  const { signOut } = useAuth()
  const act = useAction()
  const query = useQuery('pending', async (api) => {
    const me = await api.me()
    const type = me.unitRequest?.planType
    return { me, hasPlan: Boolean(type && (await api.floorplan(type))) }
  })
  const api = useApi()
  const [isEditing, setIsEditing] = useState(false)
  const [skippedUid, setSkippedUid] = useState(() => localStorage.getItem(SKIPPED_KEY))
  const me = query.data?.me
  const skip = () => {
    if (!me) return
    localStorage.setItem(SKIPPED_KEY, me.uid)
    setSkippedUid(me.uid)
  }
  const approval = me?.approval ?? 'pending'
  const isAsking = approval === 'rejected' || (approval === 'pending' && (isEditing || me?.unitRequest === null))
  const request = me?.unitRequest
  // 가입할 때는 도면을 보여주지 않으므로 이메일 인증을 마친 여기서 방향을 묻는다.
  // 신청은 이미 접수됐다. 고를 도면이 없으면 물을 것도 없다.
  const isPicking = approval === 'pending' && !isAsking && skippedUid !== me?.uid && request?.mirrored === null && query.data?.hasPlan

  return (
    <AuthCard title={isPicking || (approval === 'pending' && isAsking) ? '우리 집을 확인해 주세요' : titles[approval]} maxWidth={720}>
      <QueryView query={query}>
        {({ me }) => (
          <VStack gap={5}>
            {me.reason && <Banner status="warning" title={approval === 'suspended' ? '정지 사유' : '관리자가 남긴 사유'} description={me.reason} />}
            {approval === 'pending' && me.unitRequest && !isAsking && !isPicking && (
              <>
                {me.quickCode && (
                  <VStack gap={3}>
                    <VStack gap={1}>
                      <Text>신청번호</Text>
                      <Heading level={2} type="display-2">{me.quickCode}</Heading>
                    </VStack>
                    <Text>{`카페에 '${me.name}' 닉네임으로 "신청했어요 ${me.quickCode}"라고 댓글을 남겨 주세요. 관리자가 보고 승인합니다.`}</Text>
                    <Banner status="warning" title="간편번호 6자리와 동·호수는 카페에 쓰지 마세요" description="관리자도 간편번호는 묻지 않습니다." />
                    <Text color="secondary">승인되면 이 기기에서는 바로 이용할 수 있습니다. 다른 기기에서는 동·호수, 닉네임, 간편번호로 로그인합니다.</Text>
                  </VStack>
                )}
                <MetadataList>
                  <MetadataListItem label="신청한 호수">{unitName(me.unitRequest)}</MetadataListItem>
                  <MetadataListItem label="평면 타입">{`${me.unitRequest.planType ?? '타입 모름'} · ${orientationLabel(me.unitRequest.mirrored)}`}</MetadataListItem>
                  <MetadataListItem label={me.quickCode ? '카페 닉네임' : '이름과 관계'}>{me.quickCode ? me.name : `${me.name} (${me.relation})`}</MetadataListItem>
                  <MetadataListItem label="신청일">{shortDate(me.requestedOn)}</MetadataListItem>
                </MetadataList>
                <HStack>
                  <Button label="동·호수나 도면 고치기" onClick={() => setIsEditing(true)} />
                </HStack>
              </>
            )}
            {approval === 'rejected' && <Text>동·호수를 고쳐 다시 신청할 수 있습니다.</Text>}
            {isPicking && request && (
              <DirectionStep
                planType={request.planType}
                onSubmit={async (mirrored) => {
                  if (mirrored === null) skip()
                  else if (await act(() => api.requestUnit({ ...request, mirrored }), '관리자에게 전달했습니다.')) query.reload()
                }}
              />
            )}
            {isAsking && (
              <UnitFlow
                onDone={() => {
                  // 방향까지 물은 뒤다. 맡긴다고 답했으면 다시 묻지 않는다.
                  skip()
                  setIsEditing(false)
                  query.reload()
                }}
              />
            )}
            {approval === 'suspended' && <Text>오류라고 생각하면 관리자에게 문의해 주세요. 등록한 하자는 지워지지 않습니다.</Text>}
          </VStack>
        )}
      </QueryView>
      <HStack>
        <Button className="flush-start" label="로그아웃" variant="ghost" onClick={() => act(signOut)} />
      </HStack>
    </AuthCard>
  )
}
