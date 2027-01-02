import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { Selector } from '@astryxdesign/core/Selector'
import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import type { MemberRow } from '../../api/types'
import { useCanOpen } from '../../auth/useCanOpen'
import { ApprovalBadge } from '../../components/labels'
import { Page } from '../../components/Page'
import { DetailCard } from '../../components/DetailCard'
import { FilterBar } from '../../components/FilterBar'
import { PagedList } from '../../components/PagedList'
import { ReasonDialog } from '../../components/ReasonDialog'
import { SearchInput } from '../../components/SearchInput'
import { useAction } from '../../components/useAction'
import { approvalLabel, contactOf, orientationLabel, roleLabel, shortDate, unitName } from '../../domain/format'
import type { Approval, Role } from '../../domain/types'
import { EraseDialog } from './EraseDialog'
import { MemberDialog, type MemberAction } from './MemberDialog'
import { useFilters } from './useFilters'

type Pending = { kind: 'approve' | 'reject' | 'detail' | Exclude<MemberAction, 'restore'>; member: MemberRow }

const reasonTexts = {
  reject: { title: '신청 반려', description: '신청한 사람에게 그대로 보입니다.', actionLabel: '반려' },
  suspend: { title: '일시 정지', description: '다음 요청부터 바로 막힙니다. 해제하면 되돌아옵니다.', actionLabel: '정지' },
  moveOut: { title: '이사 처리', description: '호수 연결을 끊습니다. 하자 글은 호수에 남고, 다시 들어오려면 새로 신청해야 합니다.', actionLabel: '이사 처리' },
  grantSuper: { title: '최고 관리자 지정', description: '모든 세대의 하자와 사진을 보고, 관리자를 지정하거나 해제할 수 있게 됩니다. 꼭 필요한 사람만 지정해 주세요.', actionLabel: '최고 관리자로 지정' },
  grantAdmin: { title: '관리자 지정', description: '회원 신청과 공용부 글을 승인합니다. 다른 집의 하자와 통계는 보지 못합니다.', actionLabel: '관리자로 지정' },
  revokeAdmin: { title: '일반 권한으로 변경', description: '다음 요청부터 관리자 화면이 막힙니다. 우리 집 하자는 그대로 볼 수 있습니다.', actionLabel: '일반으로 변경' },
}

const FILTERS: { value: Role | Approval; label: string }[] = [
  { value: 'superAdmin', label: '최고 관리자' },
  { value: 'admin', label: '관리자' },
  ...(['approved', 'pending', 'rejected', 'suspended'] as const).map((value) => ({ value, label: approvalLabel[value] })),
]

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

function RequestedUnit({ member: m }: { member: MemberRow }) {
  if (!m.unitRequest) return null
  return (
    <VStack>
      <Text>{unitName(m.unitRequest)}</Text>
      <Text type="supporting">
        {m.unitRequest.planType ?? '타입 모름'} · {orientationLabel(m.unitRequest.mirrored)}
        {m.unit ? ` · 지금은 ${unitName(m.unit)}` : ''}
      </Text>
      {m.resetsPin && (
        <HStack gap={2} vAlign="center">
          <StatusDot variant="warning" label="확인 필요" />
          <Text type="supporting">간편번호 바꾸기 신청</Text>
        </HStack>
      )}
      {mismatchOf(m).map((text) => (
        <HStack key={text} gap={2} vAlign="center">
          <StatusDot variant="warning" label="확인 필요" />
          <Text type="supporting">{text}</Text>
        </HStack>
      ))}
    </VStack>
  )
}

function MemberStatus({ member: m }: { member: MemberRow }) {
  return (
    <VStack gap={1} hAlign="start">
      <HStack gap={2} vAlign="center">
        {m.approval === 'approved' ? <Text>{m.role === 'resident' ? approvalLabel.approved : roleLabel[m.role]}</Text> : <ApprovalBadge approval={m.approval} />}
      </HStack>
      {m.reason && <Text type="supporting">{m.reason}</Text>}
    </VStack>
  )
}

const memberName = (m: MemberRow) => (
  <Text>
    {m.name} ({m.relation})
  </Text>
)

export function MembersPage() {
  const api = useApi()
  const act = useAction()
  const recount = useOutletContext<() => void>()
  const { get, page, set } = useFilters()
  const [tab, state, words] = [get('tab') === 'all' ? 'all' : 'waiting', FILTERS.find(({ value }) => value === get('state'))?.value, get('q')]
  const query = useQuery(
    `members-${JSON.stringify(tab === 'waiting' ? [tab, page] : [tab, state, words, page])}`,
    async (a) => ({ tab, ...(await a.adminMemberPage(tab === 'waiting' ? { isWaiting: true } : { state, words }, page)) }),
    { keepsPrevious: true },
  )
  const isSuper = useCanOpen('superAdmin')
  const leftover = useQuery(`erased-photos-${isSuper}`, async (a) => (isSuper ? a.adminErasedPhotos() : []))
  const [pending, setPending] = useState<Pending | null>(null)
  // 휴대폰과 세로 태블릿에서는 표의 마지막 열에 있는 작업 버튼이 화면 밖으로 밀리므로 목록으로 보여준다.
  const isNarrow = useMediaQuery('(max-width: 1023px)')

  const run = async (action: () => Promise<unknown>, message: string) => {
    setPending(null)
    await act(action, message)
    query.reload()
    recount()
  }

  const person: TableColumn<MemberRow> = {
    key: 'name',
    header: '이름',
    width: proportional(1.4),
    renderCell: (m) => (
      <VStack>
        {memberName(m)}
        <Text type="supporting">{contactOf(m)}</Text>
      </VStack>
    ),
  }
  const sameUnit: TableColumn<MemberRow> = {
    key: 'sameUnitNames',
    header: '이미 승인된 같은 호수 사람',
    width: proportional(1.4),
    renderCell: (m) => (m.sameUnitNames.length ? m.sameUnitNames.join(', ') : <Text color="secondary">없음</Text>),
  }

  const decide = (member: MemberRow, size: 'sm' | 'md') => !member.canDecide ? (
    <Text type="supporting">본인 신청은 다른 관리자가 처리합니다</Text>
  ) : (
    <HStack gap={2} hAlign="end">
      <Button label="반려" size={size} variant="permission" onClick={() => setPending({ kind: 'reject', member })} />
      <Button label="승인" size={size} variant="permission-primary" onClick={() => setPending({ kind: 'approve', member })} />
    </HStack>
  )
  const openDetail = (member: MemberRow) => <Button label="자세히" size="sm" onClick={() => setPending({ kind: 'detail', member })} />

  const waitingColumns: TableColumn<MemberRow>[] = [
    person,
    {
      key: 'unitRequest',
      header: '신청한 호수',
      renderCell: (m) => <RequestedUnit member={m} />,
    },
    sameUnit,
    { key: 'requestedOn', header: '신청일', width: pixel(110), renderCell: (m) => shortDate(m.requestedOn) },
    {
      key: 'actions',
      header: '',
      width: pixel(170),
      align: 'end',
      renderCell: (member) => decide(member, 'sm'),
    },
  ]

  const allColumns: TableColumn<MemberRow>[] = [
    person,
    { key: 'unit', header: '동·호수', renderCell: (m) => (m.unit ? unitName(m.unit) : <Text color="secondary">없음</Text>) },
    {
      key: 'approval',
      header: '상태',
      width: proportional(1.4),
      renderCell: (m) => <MemberStatus member={m} />,
    },
    {
      key: 'actions',
      header: '',
      width: pixel(110),
      align: 'end',
      renderCell: openDetail,
    },
  ]

  const noWaiting = <EmptyState isCompact title="기다리는 신청이 없습니다" description="빠른 가입 신청과, 이메일 인증을 마친 신청이 여기에 올라옵니다." />
  const noMatch = <EmptyState isCompact title="조건에 맞는 회원이 없습니다" />

  return (
    <Page title="회원" width="full">
      {(leftover.data?.length ?? 0) > 0 && (
        <Banner
          status="warning"
          title={`완전 삭제한 회원의 사진 파일 ${leftover.data!.length}개가 아직 저장소에 남아 있습니다`}
          description="아무도 볼 수 없는 상태이지만, 파일까지 지워야 삭제가 끝납니다."
          endContent={
            <Button
              label="남은 파일 지우기"
              size="sm"
              onClick={async () => {
                await act(() => api.adminSweepPhotos(), '남은 사진 파일을 지웠습니다.')
                leftover.reload()
              }}
            />
          }
        />
      )}
      <DetailCard>
        <TabList value={tab} onChange={(next) => set({ tab: next })} edge="outsetStart" hasDivider>
          <Tab value="waiting" label={`승인 대기 ${query.data?.waiting ?? ''}`} />
          <Tab value="all" label={`전체 회원 ${query.data?.all ?? ''}`} />
        </TabList>
        {tab === 'all' && (
          <FilterBar>
            <SearchInput placeholder="이름, 이메일, 신청번호, 동·호수" width={260} value={words} onChange={(value) => set({ q: value })} />
            <Selector label="상태" isLabelHidden hasClear placeholder="모든 상태" width={150} options={FILTERS} value={state ?? null} onChange={(value) => set({ state: value })} />
          </FilterBar>
        )}
        {/* 탭을 옮기는 동안 앞 탭의 회원에게 이 탭의 작업 버튼이 붙지 않게 한다. */}
        <PagedList query={query.data?.tab === tab ? query : { ...query, data: undefined }} unit="명" onPage={(next) => set({ page: next })}>
          {(members) => {
            if (tab === 'waiting') {
              if (!isNarrow) return <Table data={members} columns={waitingColumns} idKey="uid" emptyState={noWaiting} />
              if (members.length === 0) return noWaiting
              return (
                <List hasDividers edge="flush">
                  {members.map((m) => (
                    <ListItem
                      key={m.uid}
                      label={memberName(m)}
                      description={
                        <VStack gap={2}>
                          <Text type="supporting">{`${contactOf(m)} · ${shortDate(m.requestedOn)} 신청`}</Text>
                          <RequestedUnit member={m} />
                          {m.sameUnitNames.length > 0 && <Text type="supporting">{`이미 승인된 같은 호수 사람: ${m.sameUnitNames.join(', ')}`}</Text>}
                          {decide(m, 'md')}
                        </VStack>
                      }
                    />
                  ))}
                </List>
              )
            }
            if (!isNarrow) return <Table data={members} columns={allColumns} idKey="uid" emptyState={noMatch} />
            if (members.length === 0) return noMatch
            return (
              <List hasDividers edge="flush">
                {members.map((m) => (
                  <ListItem
                    key={m.uid}
                    align="start"
                    label={memberName(m)}
                    description={
                      <VStack gap={1}>
                        <Text type="supporting">{m.unit ? unitName(m.unit) : '동·호수 없음'}</Text>
                        {/* 승인된 일반 회원이 대부분이라 다른 상태일 때만 적는다. */}
                        {(m.approval !== 'approved' || m.role !== 'resident') && <MemberStatus member={m} />}
                      </VStack>
                    }
                    endContent={openDetail(m)}
                  />
                ))}
              </List>
            )
          }}
        </PagedList>
      </DetailCard>
      {pending?.kind === 'approve' && pending.member.unitRequest && (
        <AlertDialog
          isOpen
          onOpenChange={() => setPending(null)}
          title={pending.member.resetsPin ? `${pending.member.name} 님의 간편번호를 바꿀까요?` : `${pending.member.name} 님을 승인할까요?`}
          description={`${
            pending.member.quickCode ? `카페에서 '${pending.member.name}' 님이 쓴 댓글에 신청번호 ${pending.member.quickCode}이(가) 있는지, 그 집에 사는 분이 맞는지 확인해 주세요. ` : ''
          }${pending.member.resetsPin ? '이미 승인된 같은 닉네임의 회원이 있습니다. 승인하면 이번 신청의 번호로 바뀌고, 그 회원이 쓰던 기기는 모두 로그아웃됩니다. ' : ''}${unitName(pending.member.unitRequest)}의 하자와 사진을 모두 볼 수 있게 됩니다.${
            pending.member.sameUnitNames.length && !pending.member.resetsPin ? ` 이 호수에는 이미 ${pending.member.sameUnitNames.join(', ')} 님이 있습니다. 가족이 맞는지 확인해 주세요.` : ''
          }${
            pending.member.requestedUnit?.planType && pending.member.requestedUnit.planType !== pending.member.unitRequest.planType
              ? ` 평면 타입은 신청한 값이 아니라 표의 ${pending.member.requestedUnit.planType}를 씁니다. 표가 틀렸다면 '동·호수'에서 고쳐 주세요.`
              : ''
          }`}
          cancelLabel="취소"
          actionLabel="승인"
          actionVariant="permission-primary"
          onAction={() => run(() => api.adminApproveMember(pending.member.uid, pending.member.unitRequest!), '승인했습니다.')}
        />
      )}
      {pending?.kind === 'detail' && (
        <MemberDialog
          member={pending.member}
          onClose={() => setPending(null)}
          onAction={(kind) => {
            if (kind === 'restore') void run(() => api.adminRestoreMember(pending.member.uid), '정지를 해제했습니다.')
            else setPending({ kind, member: pending.member })
          }}
        />
      )}
      {pending?.kind === 'erase' && (
        <EraseDialog
          member={pending.member}
          onClose={() => setPending(null)}
          onDone={() => {
            setPending(null)
            query.reload()
            leftover.reload()
            recount()
          }}
        />
      )}
      {pending && pending.kind !== 'approve' && pending.kind !== 'detail' && pending.kind !== 'erase' && (
        <ReasonDialog
          {...reasonTexts[pending.kind]}
          actionVariant={pending.kind === 'grantAdmin' || pending.kind === 'grantSuper' ? 'permission-primary' : 'destructive'}
          title={`${pending.member.name} 님 ${reasonTexts[pending.kind].title}`}
          onClose={() => setPending(null)}
          onSubmit={(reason) => {
            const { uid } = pending.member
            const actions = {
              reject: () => api.adminRejectMember(uid, reason),
              suspend: () => api.adminSuspendMember(uid, reason),
              moveOut: () => api.adminMoveOutMember(uid, reason),
              grantSuper: () => api.adminSetRole(uid, 'superAdmin', reason),
              grantAdmin: () => api.adminSetRole(uid, 'admin', reason),
              revokeAdmin: () => api.adminSetRole(uid, 'resident', reason),
            }
            const kind = pending.kind as keyof typeof actions
            void run(actions[kind], `${reasonTexts[kind].title} 처리했습니다.`)
          }}
        />
      )}
    </Page>
  )
}
