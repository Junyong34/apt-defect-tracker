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
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { Switch } from '@astryxdesign/core/Switch'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useQuery } from '../../api/context'
import type { UnitRow } from '../../api/types'
import { DetailCard } from '../../components/DetailCard'
import { FilterBar } from '../../components/FilterBar'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { PagedList } from '../../components/PagedList'
import { SearchInput } from '../../components/SearchInput'
import { useAction } from '../../components/useAction'
import { lineOf, orientationLabel, unitName } from '../../domain/format'
import { PLAN_TYPES, type LogEntry, type PlanType, type Unit } from '../../domain/types'
import { shrinkPhoto } from '../../lib/shrinkPhoto'
import { DongSelector } from './DongSelector'
import { useFilters } from './useFilters'

function UnitDialog({ unit, onSave, onClose }: { unit: Unit; onSave: (type: PlanType, mirrored: boolean, isWholeLine: boolean) => void; onClose: () => void }) {
  const [planType, setPlanType] = useState(unit.planType)
  const [mirrored, setMirrored] = useState(unit.mirrored)
  const [isWholeLine, setIsWholeLine] = useState(false)
  const { data: plan } = useQuery(`unit-plan-${planType}`, async (api) => (planType ? api.floorplan(planType) : null))
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={520}>
      <Layout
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

export function UnitsPage() {
  const api = useApi()
  const act = useAction()
  const { get, page, set } = useFilters()
  const [dong, ho, isUncheckedOnly] = [get('dong'), get('ho'), get('only') === 'unchecked']
  const dongs = useQuery('admin-dongs', (a) => a.adminDongs())
  const query = useQuery(
    `units-${JSON.stringify([dong, ho, isUncheckedOnly, page])}`,
    (a) => a.adminUnitPage({ dong: Number(dong) || undefined, ho, isUncheckedOnly }, page),
    { keepsPrevious: true },
  )
  const [editing, setEditing] = useState<Unit | null>(null)
  // 휴대폰과 세로 태블릿에서는 표의 마지막 열에 있는 작업 버튼이 화면 밖으로 밀리므로 목록으로 보여준다.
  const isNarrow = useMediaQuery('(max-width: 1023px)')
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
  const noMatch = <EmptyState isCompact title="조건에 맞는 호수가 없습니다" />
  return (
    <Page title="동·호수" description="평면 타입은 사람이 아니라 호수에 저장됩니다. 같은 집 가족은 같은 도면을 봅니다." width="full">
      <DetailCard>
        <FilterBar>
          <DongSelector dongs={dongs.data ?? []} value={dong} onChange={(value) => set({ dong: value })} />
          <SearchInput label="호" placeholder="호수" inputMode="numeric" width={140} value={ho} onChange={(value) => set({ ho: value })} />
          <Switch label="방향 미확인만" value={isUncheckedOnly} onChange={(isOn) => set({ only: isOn ? 'unchecked' : null })} />
        </FilterBar>
        <PagedList query={query} unit="세대" onPage={(next) => set({ page: next })}>
          {(units) =>
            !isNarrow ? (
              <Table data={units} columns={columns} idKey="id" emptyState={noMatch} />
            ) : units.length === 0 ? (
              noMatch
            ) : (
              <List hasDividers edge="flush">
                {units.map((unit) => (
                  <ListItem
                    key={unit.id}
                    label={<Text>{unitName(unit)}</Text>}
                    description={
                      <VStack>
                        <Text type="supporting">{`${unit.planType ?? '타입 미정'} · ${orientationOf(unit)}`}</Text>
                        {unit.people.length > 0 && <Text type="supporting">{`가입한 사람: ${unit.people.join(', ')}`}</Text>}
                      </VStack>
                    }
                    endContent={openEdit(unit)}
                  />
                ))}
              </List>
            )
          }
        </PagedList>
      </DetailCard>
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
    <Page title="도면" description="타입마다 기본 방향과 좌우 반전 도면을 한 장씩 등록합니다." width="full">
      <QueryView query={query}>
        {(rows) => {
          const plan = rows.find((row) => row.type === selected)?.plan
          return (
            <Grid columns={{ minWidth: 300, max: 2 }} gap={4} className="home-pair-grid">
              <DetailCard title="평면 타입">
                <List hasDividers edge="flush" className="row-list" aria-label="평면 타입">
                  {rows.map((row) => (
                    <ListItem
                      key={row.type}
                      label={row.type}
                      isSelected={row.type === selected}
                      onClick={() => setSelected(row.type)}
                      endContent={
                        <HStack gap={2} vAlign="center">
                          <StatusDot variant={row.plan ? 'success' : 'neutral'} label={row.plan ? '등록됨' : '없음'} />
                          <Text>{row.plan ? '등록됨' : '도면 없음'}</Text>
                        </HStack>
                      }
                    />
                  ))}
                </List>
              </DetailCard>
              <DetailCard title={selected} action={<Button label={plan ? '도면 바꾸기' : '도면 올리기'} onClick={() => setIsUploading(true)} />}>
                {plan ? (
                  [false, true].map((mirrored) => (
                    <VStack key={String(mirrored)} gap={2}>
                      <Text>{mirrored ? '좌우 반전' : '기본 방향'}</Text>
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
              </DetailCard>
            </Grid>
          )
        }}
      </QueryView>
    </Page>
  )
}

export function LogsPage() {
  const { get, page, set } = useFilters()
  const [action, words] = [get('action'), get('q')]
  const query = useQuery(`logs-${JSON.stringify([action, words, page])}`, (api) => api.adminLogPage({ action: action || undefined, words }, page), { keepsPrevious: true })
  const columns: TableColumn<LogEntry>[] = [
    {
      key: 'action',
      header: '한 일',
      width: proportional(1.8),
      renderCell: (log) => (
        <VStack>
          <Text>{log.action}</Text>
          {log.reason && <Text type="supporting">{log.reason}</Text>}
        </VStack>
      ),
    },
    { key: 'target', header: '대상', width: proportional(1.2) },
    { key: 'actor', header: '처리한 사람', width: pixel(120) },
    { key: 'at', header: '시간', width: pixel(160) },
  ]
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  const noMatch = <EmptyState isCompact title="조건에 맞는 기록이 없습니다" />
  return (
    <Page title="변경 기록" description="승인과 권한 변경 기록은 관리자도 고치거나 지울 수 없습니다. 회원을 완전히 삭제하면 그 회원의 이름만 지워집니다." width="full">
      <DetailCard>
        <FilterBar>
          <Selector label="한 일" isLabelHidden hasClear placeholder="모든 일" width={190} options={query.data?.actions ?? []} value={action || null} onChange={(value) => set({ action: value })} />
          <SearchInput placeholder="사람, 대상, 사유" width={240} value={words} onChange={(value) => set({ q: value })} />
        </FilterBar>
        <PagedList query={query} onPage={(next) => set({ page: next })}>
          {(logs) =>
            !isNarrow ? (
              <Table data={logs} columns={columns} idKey="id" emptyState={noMatch} />
            ) : logs.length === 0 ? (
              noMatch
            ) : (
              <List hasDividers edge="flush">
                {logs.map((log) => (
                  <ListItem
                    key={log.id}
                    label={<Text>{`${log.action} · ${log.target}`}</Text>}
                    description={
                      <VStack>
                        <Text type="supporting">{`${log.at} ${log.actor}`}</Text>
                        {log.reason && <Text type="supporting">{`사유: ${log.reason}`}</Text>}
                      </VStack>
                    }
                  />
                ))}
              </List>
            )
          }
        </PagedList>
      </DetailCard>
    </Page>
  )
}
