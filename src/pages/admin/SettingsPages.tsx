import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { FileInput } from '@astryxdesign/core/FileInput'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { Switch } from '@astryxdesign/core/Switch'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { lineOf, orientationLabel, unitName } from '../../domain/format'
import { PLAN_TYPES, type LogEntry, type PlanType, type Unit } from '../../domain/types'
import { shrinkPhoto } from '../../lib/shrinkPhoto'

function UnitDialog({ unit, onSave, onClose }: { unit: Unit; onSave: (type: PlanType, mirrored: boolean, isWholeLine: boolean) => void; onClose: () => void }) {
  const [planType, setPlanType] = useState(unit.planType)
  const [mirrored, setMirrored] = useState(unit.mirrored)
  const [isWholeLine, setIsWholeLine] = useState(false)
  const { data: plan } = useQuery(`unit-plan-${planType}`, async (api) => (planType ? api.floorplan(planType) : null))
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={520}>
      <Layout
        height="auto"
        header={<DialogHeader title={`${unitName(unit)} 평면`} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <VStack gap={4}>
              <Selector
                label="평면 타입"
                options={[...PLAN_TYPES]}
                value={planType ?? undefined}
                onChange={(value) => setPlanType(PLAN_TYPES.find((type) => type === value) ?? null)}
              />
              <Switch label="좌우 반전" description="바꿔도 이미 찍은 하자는 같은 방에 남습니다." value={mirrored} onChange={setMirrored} />
              <CheckboxInput
                label={`${unit.dong}동 ${lineOf(unit)}호 라인 전체에 적용`}
                description="위아래로 이어진 모든 층을 한 번에 확인 처리합니다."
                value={isWholeLine}
                onChange={setIsWholeLine}
              />
              {plan ? (
                <Card padding={0}>
                  <FloorPlan plan={plan} mirrored={mirrored} label="선택한 평면" />
                </Card>
              ) : (
                <Text color="secondary">이 타입의 도면은 아직 없습니다.</Text>
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label="저장" variant="primary" isDisabled={!planType} onClick={() => planType && onSave(planType, mirrored, isWholeLine)} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

type UnitRow = Unit & { people: string[] }

export function UnitsPage() {
  const api = useApi()
  const act = useAction()
  const [params, setParams] = useSearchParams()
  const isUncheckedOnly = params.get('only') === 'unchecked'
  const [ho, setHo] = useState('')
  const query = useQuery('units', async (a) => {
    const [units, members] = await Promise.all([a.adminUnits(), a.adminMembers()])
    const people = Map.groupBy(
      members.filter((m) => m.unit && m.approval === 'approved'),
      (m) => m.unit!.id,
    )
    return units.map((unit): UnitRow => ({ ...unit, people: (people.get(unit.id) ?? []).map((m) => `${m.name} (${m.relation})`) }))
  })
  const [editing, setEditing] = useState<Unit | null>(null)
  const [dong, setDong] = useState<number | null>(null)
  // 휴대폰에서는 표의 마지막 열에 있는 작업 버튼이 화면 밖으로 밀리므로 목록으로 보여준다.
  const isNarrow = useMediaQuery('(max-width: 768px)')
  const orientationOf = (unit: Unit) => `${orientationLabel(unit.mirrored)}${unit.isOrientationChecked ? '' : ' (추정)'}`
  const openEdit = (unit: Unit) => <Button label="바꾸기" size="sm" onClick={() => setEditing(unit)} />
  const columns: TableColumn<UnitRow>[] = [
    { key: 'dong', header: '동·호수', renderCell: (unit) => unitName(unit) },
    { key: 'planType', header: '평면 타입', renderCell: (unit) => unit.planType ?? <Text color="secondary">미정</Text> },
    { key: 'mirrored', header: '방향', renderCell: orientationOf },
    { key: 'people', header: '가입한 사람', width: proportional(1.6), renderCell: (unit) => unit.people.join(', ') || <Text color="secondary">없음</Text> },
    {
      key: 'actions',
      header: '',
      width: pixel(120),
      align: 'end',
      renderCell: openEdit,
    },
  ]
  return (
    <Page title="동·호수" description="평면 타입은 사람이 아니라 호수에 저장됩니다. 같은 집 가족은 같은 도면을 봅니다.">
      <QueryView query={query}>
        {(units) => {
          const dongs = [...new Set(units.map((unit) => unit.dong))]
          const selected = dong ?? dongs[0]
          const shown = units.filter((unit) => unit.dong === selected && String(unit.ho).includes(ho.trim()) && !(isUncheckedOnly && unit.isOrientationChecked))
          const noMatch = <EmptyState isCompact title="조건에 맞는 호수가 없습니다" />
          return (
            <VStack gap={4}>
              <HStack gap={3} wrap="wrap" vAlign="center">
                <Selector
                  label="동"
                  isLabelHidden
                  width={140}
                  options={dongs.map((value) => ({ value: String(value), label: `${value}동` }))}
                  value={String(selected)}
                  onChange={(value) => setDong(Number(value))}
                />
                <TextInput label="호" isLabelHidden type="search" startIcon="search" placeholder="호수" inputMode="numeric" hasClear width={140} value={ho} onChange={setHo} />
                <Switch label="방향 미확인만" value={isUncheckedOnly} onChange={(isOn) => setParams(isOn ? { only: 'unchecked' } : {}, { replace: true })} />
                <Text color="secondary">{`${shown.length}세대`}</Text>
              </HStack>
              {!isNarrow ? (
                <Table data={shown} columns={columns} idKey="id" emptyState={noMatch} />
              ) : shown.length === 0 ? (
                noMatch
              ) : (
                <List hasDividers edge="flush">
                  {shown.map((unit) => (
                    <ListItem
                      key={unit.id}
                      label={<Text weight="semibold">{unitName(unit)}</Text>}
                      description={
                        <VStack>
                          <Text type="supporting">{`${unit.planType ?? '타입 미정'} · ${orientationOf(unit)}`}</Text>
                          <Text type="supporting">{`가입한 사람: ${unit.people.join(', ') || '없음'}`}</Text>
                        </VStack>
                      }
                      endContent={openEdit(unit)}
                    />
                  ))}
                </List>
              )}
            </VStack>
          )
        }}
      </QueryView>
      {editing && (
        <UnitDialog
          unit={editing}
          onClose={() => setEditing(null)}
          onSave={async (planType, mirrored, isWholeLine) => {
            await act(() => api.adminSetUnitPlan(editing.id, planType, mirrored, isWholeLine), '평면을 바꿨습니다.')
            setEditing(null)
            query.reload()
          }}
        />
      )}
    </Page>
  )
}

const PLAN_SIDE = 1600

function PlanDialog({ type, onDone, onClose }: { type: PlanType; onDone: () => void; onClose: () => void }) {
  const api = useApi()
  const act = useAction()
  const [image, setImage] = useState<File | null>(null)
  const [mirroredImage, setMirroredImage] = useState<File | null>(null)
  const pick = (set: (file: File | null) => void) => (file: File | File[] | null) => set(file instanceof File ? file : null)
  const save = async () => {
    if (!image || !mirroredImage) return
    const isDone = await act(async () => {
      const files = await Promise.all([image, mirroredImage].map((file) => shrinkPhoto(file, PLAN_SIDE)))
      await api.adminSetFloorplan(type, files[0], files[1])
    }, '도면을 바꿨습니다.')
    if (isDone) onDone()
  }
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={480}>
      <Layout
        height="auto"
        header={<DialogHeader title={`${type} 도면`} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <VStack gap={4}>
              <Text>두 그림은 크기가 같아야 합니다. 이미 찍은 하자 위치가 밀리지 않도록 지금 도면과 같은 범위로 잘라 주세요.</Text>
              <FileInput label="기본 방향" accept="image/png,image/jpeg" placeholder="그림 고르기" value={image} onChange={pick(setImage)} />
              <FileInput label="좌우 반전" accept="image/png,image/jpeg" placeholder="그림 고르기" value={mirroredImage} onChange={pick(setMirroredImage)} />
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label="저장" variant="primary" isDisabled={!image || !mirroredImage} onClick={save} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

export function FloorplansPage() {
  const query = useQuery('floorplans', (api) => api.adminFloorplans())
  const [selected, setSelected] = useState<PlanType>('74A')
  const [isUploading, setIsUploading] = useState(false)
  return (
    <Page title="도면" description="타입마다 기본 방향과 좌우 반전 도면을 한 장씩 등록합니다.">
      <QueryView query={query}>
        {(rows) => {
          const plan = rows.find((row) => row.type === selected)?.plan
          return (
            <Grid columns={{ minWidth: 300, max: 2 }} gap={6}>
              <List hasDividers header="평면 타입">
                {rows.map((row) => (
                  <ListItem
                    key={row.type}
                    label={row.type}
                    isSelected={row.type === selected}
                    onClick={() => setSelected(row.type)}
                    endContent={
                      <HStack gap={1.5} vAlign="center">
                        <StatusDot variant={row.plan ? 'success' : 'neutral'} label={row.plan ? '등록됨' : '없음'} />
                        <Text>{row.plan ? '등록됨' : '도면 없음'}</Text>
                      </HStack>
                    }
                  />
                ))}
              </List>
              <VStack gap={4}>
                <HStack gap={3} vAlign="center">
                  <StackItem size="fill">
                    <Heading level={2}>{selected}</Heading>
                  </StackItem>
                  <Button label={plan ? '도면 바꾸기' : '도면 올리기'} onClick={() => setIsUploading(true)} />
                </HStack>
                {plan ? (
                  [false, true].map((mirrored) => (
                    <VStack key={String(mirrored)} gap={2}>
                      <Text weight="semibold">{mirrored ? '좌우 반전' : '기본 방향'}</Text>
                      <Card padding={0}>
                        <FloorPlan plan={plan} mirrored={mirrored} label={`${selected} ${mirrored ? '반전' : '기본'} 도면`} />
                      </Card>
                    </VStack>
                  ))
                ) : (
                  <Banner status="info" title="아직 도면이 없습니다" description="기본 방향과 좌우 반전 그림을 올려 주세요." />
                )}
                {plan && plan.rooms.length === 0 && (
                  <Banner status="info" title="방 위치가 아직 없습니다" description="그림은 있지만 어디가 거실인지 정하지 않았습니다. 이 타입의 집은 도면에 위치를 찍은 뒤 공간을 목록에서 직접 고릅니다." />
                )}
                {isUploading && (
                  <PlanDialog
                    type={selected}
                    onClose={() => setIsUploading(false)}
                    onDone={() => {
                      setIsUploading(false)
                      query.reload()
                    }}
                  />
                )}
              </VStack>
            </Grid>
          )
        }}
      </QueryView>
    </Page>
  )
}

export function LogsPage() {
  const query = useQuery('logs', (api) => api.adminLogs())
  const [action, setAction] = useState<string | null>(null)
  const [words, setWords] = useState('')
  const columns: TableColumn<LogEntry>[] = [
    { key: 'at', header: '시간', width: pixel(160) },
    { key: 'actor', header: '처리한 사람', width: pixel(110) },
    { key: 'action', header: '한 일', width: pixel(170) },
    { key: 'target', header: '대상', width: proportional(1.2) },
    { key: 'reason', header: '사유', width: proportional(1.6), renderCell: (log) => log.reason || '-' },
  ]
  return (
    <Page title="변경 기록" description="승인과 권한 변경 기록은 관리자도 고치거나 지울 수 없습니다. 회원을 완전히 삭제하면 그 회원의 이름만 지워집니다." width="full">
      <QueryView query={query}>
        {(logs) => (
          <VStack gap={4}>
            <HStack gap={3} wrap="wrap">
              <Selector label="한 일" isLabelHidden hasClear placeholder="모든 일" width={190} options={[...new Set(logs.map((log) => log.action))].sort()} value={action} onChange={setAction} />
              <TextInput label="검색" isLabelHidden type="search" startIcon="search" placeholder="사람, 대상, 사유" hasClear width={240} value={words} onChange={setWords} />
            </HStack>
            <Table
              data={logs.filter((log) => (!action || log.action === action) && [log.actor, log.target, log.reason].join(' ').includes(words.trim()))}
              columns={columns}
              idKey="id"
              emptyState={<EmptyState isCompact title="조건에 맞는 기록이 없습니다" />}
            />
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
