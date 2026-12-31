import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useQuery } from '../../api/context'
import type { MemberRow } from '../../api/types'
import { ApprovalBadge } from '../../components/labels'
import { Page, QueryView } from '../../components/Page'
import { ReasonDialog } from '../../components/ReasonDialog'
import { useAction } from '../../components/useAction'
import { orientationLabel, shortDate, unitName } from '../../domain/format'

type Pending = { kind: 'approve' | 'reject' | 'suspend' | 'moveOut'; member: MemberRow }

const reasonTexts = {
  reject: { title: '신청 반려', description: '신청한 사람에게 그대로 보입니다.', actionLabel: '반려' },
  suspend: { title: '일시 정지', description: '다음 요청부터 바로 막힙니다. 해제하면 되돌아옵니다.', actionLabel: '정지' },
  moveOut: { title: '이사 처리', description: '호수 연결을 끊습니다. 하자 글은 호수에 남고, 다시 들어오려면 새로 신청해야 합니다.', actionLabel: '이사 처리' },
}

const isWaiting = (m: MemberRow) => m.unitRequest !== null && (m.approval === 'pending' || m.approval === 'approved')

/** 신청한 사람이 고른 값과 호수 표가 다른 점. 표가 틀렸을 수도 있어 막지 않고 알리기만 한다. */
function mismatchOf({ unitRequest, requestedUnit }: MemberRow): string[] {
  if (!unitRequest || !requestedUnit) return []
  const { planType, mirrored, isOrientationChecked } = requestedUnit
  const texts: string[] = []
  if (planType && unitRequest.planType !== planType) texts.push(`표에는 ${planType}`)
  if (unitRequest.mirrored !== null && unitRequest.mirrored !== mirrored) {
    texts.push(`${isOrientationChecked ? '등록된' : '추정'} 방향은 ${orientationLabel(mirrored)}`)
  }
  return texts
}

export function MembersPage() {
  const api = useApi()
  const act = useAction()
  const query = useQuery('members', (a) => a.adminMembers())
  const [tab, setTab] = useState('waiting')
  const [pending, setPending] = useState<Pending | null>(null)

  const run = async (action: () => Promise<unknown>, message: string) => {
    setPending(null)
    await act(action, message)
    query.reload()
  }

  const person: TableColumn<MemberRow> = {
    key: 'name',
    header: '이름',
    width: proportional(1.4),
    renderCell: (m) => (
      <VStack>
        <Text weight="semibold">
          {m.name} ({m.relation})
        </Text>
        <Text type="supporting">{m.email}</Text>
      </VStack>
    ),
  }
  const sameUnit: TableColumn<MemberRow> = {
    key: 'sameUnitNames',
    header: '이미 승인된 같은 호수 사람',
    width: proportional(1.4),
    renderCell: (m) => (m.sameUnitNames.length ? m.sameUnitNames.join(', ') : <Text color="secondary">없음</Text>),
  }

  const waitingColumns: TableColumn<MemberRow>[] = [
    person,
    {
      key: 'unitRequest',
      header: '신청한 호수',
      renderCell: (m) =>
        m.unitRequest && (
          <VStack>
            <Text>{unitName(m.unitRequest)}</Text>
            <Text type="supporting">
              {m.unitRequest.planType ?? '타입 모름'} · {orientationLabel(m.unitRequest.mirrored)}
              {m.unit ? ` · 지금은 ${unitName(m.unit)}` : ''}
            </Text>
            {mismatchOf(m).map((text) => (
              <HStack key={text} gap={1.5} vAlign="center">
                <StatusDot variant="warning" label="확인 필요" />
                <Text type="supporting">{text}</Text>
              </HStack>
            ))}
          </VStack>
        ),
    },
    sameUnit,
    { key: 'requestedOn', header: '신청일', width: pixel(110), renderCell: (m) => shortDate(m.requestedOn) },
    {
      key: 'actions',
      header: '',
      width: pixel(170),
      align: 'end',
      renderCell: (member) => (
        <HStack gap={2} hAlign="end">
          <Button label="반려" size="sm" onClick={() => setPending({ kind: 'reject', member })} />
          <Button label="승인" size="sm" variant="primary" onClick={() => setPending({ kind: 'approve', member })} />
        </HStack>
      ),
    },
  ]

  const allColumns: TableColumn<MemberRow>[] = [
    person,
    { key: 'unit', header: '동·호수', renderCell: (m) => (m.unit ? unitName(m.unit) : <Text color="secondary">없음</Text>) },
    {
      key: 'approval',
      header: '상태',
      width: proportional(1.4),
      renderCell: (m) => (
        <VStack gap={1} hAlign="start">
          <HStack gap={2} vAlign="center">
            <ApprovalBadge approval={m.approval} />
            {m.role === 'admin' && <Text>관리자</Text>}
          </HStack>
          {m.reason && <Text type="supporting">{m.reason}</Text>}
        </VStack>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: pixel(210),
      align: 'end',
      renderCell: (member) => (
        <HStack gap={2} hAlign="end">
          {member.approval === 'approved' && <Button label="일시 정지" size="sm" onClick={() => setPending({ kind: 'suspend', member })} />}
          {member.approval === 'suspended' && (
            <Button label="정지 해제" size="sm" onClick={() => run(() => api.adminRestoreMember(member.uid), '정지를 해제했습니다.')} />
          )}
          {member.unit && <Button label="이사 처리" size="sm" onClick={() => setPending({ kind: 'moveOut', member })} />}
        </HStack>
      ),
    },
  ]

  return (
    <Page title="회원" width="full">
      <QueryView query={query}>
        {(members) => {
          const waiting = members.filter(isWaiting)
          return (
            <VStack gap={4}>
              <TabList value={tab} onChange={setTab} hasDivider>
                <Tab value="waiting" label={`승인 대기 ${waiting.length}`} />
                <Tab value="all" label={`전체 회원 ${members.length}`} />
              </TabList>
              {tab === 'waiting' ? (
                <Table
                  data={waiting}
                  columns={waitingColumns}
                  idKey="uid"
                  emptyState={<EmptyState isCompact title="기다리는 신청이 없습니다" description="이메일 인증을 마친 신청만 여기에 올라옵니다." />}
                />
              ) : (
                <Table data={members} columns={allColumns} idKey="uid" />
              )}
            </VStack>
          )
        }}
      </QueryView>
      {pending?.kind === 'approve' && pending.member.unitRequest && (
        <AlertDialog
          isOpen
          onOpenChange={() => setPending(null)}
          title={`${pending.member.name} 님을 승인할까요?`}
          description={`${unitName(pending.member.unitRequest)}의 하자와 사진을 모두 볼 수 있게 됩니다.${
            pending.member.sameUnitNames.length ? ` 이 호수에는 이미 ${pending.member.sameUnitNames.join(', ')} 님이 있습니다. 가족이 맞는지 확인해 주세요.` : ''
          }${
            pending.member.requestedUnit?.planType && pending.member.requestedUnit.planType !== pending.member.unitRequest.planType
              ? ` 평면 타입은 신청한 값이 아니라 표의 ${pending.member.requestedUnit.planType}를 씁니다. 표가 틀렸다면 '동·호수'에서 고쳐 주세요.`
              : ''
          }`}
          cancelLabel="취소"
          actionLabel="승인"
          actionVariant="primary"
          onAction={() => run(() => api.adminApproveMember(pending.member.uid), '승인했습니다.')}
        />
      )}
      {pending && pending.kind !== 'approve' && (
        <ReasonDialog
          {...reasonTexts[pending.kind]}
          onClose={() => setPending(null)}
          onSubmit={(reason) => {
            const { uid } = pending.member
            const actions = {
              reject: () => api.adminRejectMember(uid, reason),
              suspend: () => api.adminSuspendMember(uid, reason),
              moveOut: () => api.adminMoveOutMember(uid, reason),
            }
            const kind = pending.kind as keyof typeof actions
            void run(actions[kind], `${reasonTexts[kind].title} 처리했습니다.`)
          }}
        />
      )}
    </Page>
  )
}
