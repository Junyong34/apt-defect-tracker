import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Grid } from '@astryxdesign/core/Grid'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { Switch } from '@astryxdesign/core/Switch'
import { pixel, proportional, Table, type TableColumn } from '@astryxdesign/core/Table'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useQuery } from '../../api/context'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { orientationLabel, unitName } from '../../domain/format'
import { PLAN_TYPES, type LogEntry, type PlanType, type Unit } from '../../domain/types'

function UnitDialog({ unit, onSave, onClose }: { unit: Unit; onSave: (type: PlanType, mirrored: boolean) => void; onClose: () => void }) {
  const [planType, setPlanType] = useState(unit.planType)
  const [mirrored, setMirrored] = useState(unit.mirrored)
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
              <Button label="저장" variant="primary" isDisabled={!planType} onClick={() => planType && onSave(planType, mirrored)} />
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
  const query = useQuery('units', (a) => a.adminUnits())
  const [editing, setEditing] = useState<Unit | null>(null)
  const [dong, setDong] = useState<number | null>(null)
  const columns: TableColumn<Unit>[] = [
    { key: 'dong', header: '동·호수', renderCell: (unit) => unitName(unit) },
    { key: 'planType', header: '평면 타입', renderCell: (unit) => unit.planType ?? <Text color="secondary">미정</Text> },
    { key: 'mirrored', header: '방향', renderCell: (unit) => `${orientationLabel(unit.mirrored)}${unit.isOrientationChecked ? '' : ' (추정)'}` },
    {
      key: 'actions',
      header: '',
      width: pixel(120),
      align: 'end',
      renderCell: (unit) => <Button label="바꾸기" size="sm" onClick={() => setEditing(unit)} />,
    },
  ]
  return (
    <Page title="동·호수" description="평면 타입은 사람이 아니라 호수에 저장됩니다. 같은 집 가족은 같은 도면을 봅니다.">
      <QueryView query={query}>
        {(units) => {
          const dongs = [...new Set(units.map((unit) => unit.dong))]
          const selected = dong ?? dongs[0]
          return (
            <VStack gap={4}>
              <Selector
                label="동"
                isLabelHidden
                width={140}
                options={dongs.map((value) => ({ value: String(value), label: `${value}동` }))}
                value={String(selected)}
                onChange={(value) => setDong(Number(value))}
              />
              <Table data={units.filter((unit) => unit.dong === selected)} columns={columns} idKey="id" />
            </VStack>
          )
        }}
      </QueryView>
      {editing && (
        <UnitDialog
          unit={editing}
          onClose={() => setEditing(null)}
          onSave={async (planType, mirrored) => {
            await act(() => api.adminSetUnitPlan(editing.id, planType, mirrored), '평면을 바꿨습니다.')
            setEditing(null)
            query.reload()
          }}
        />
      )}
    </Page>
  )
}

export function FloorplansPage() {
  const query = useQuery('floorplans', (api) => api.adminFloorplans())
  const [selected, setSelected] = useState<PlanType>('74A')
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
                <Heading level={2}>{selected}</Heading>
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
                  <Banner status="info" title="아직 도면이 없습니다" description="도면이 없어도 입주민은 공간 이름만 골라 하자를 등록할 수 있게 할 예정입니다." />
                )}
                <HStack>
                  <Button label="도면 올리기" isDisabled tooltip="서버를 연결한 뒤 쓸 수 있습니다." />
                </HStack>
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
  const columns: TableColumn<LogEntry>[] = [
    { key: 'at', header: '시간', width: pixel(160) },
    { key: 'actor', header: '처리한 사람', width: pixel(110) },
    { key: 'action', header: '한 일', width: pixel(140) },
    { key: 'target', header: '대상', width: proportional(1.2) },
    { key: 'reason', header: '사유', width: proportional(1.6), renderCell: (log) => log.reason || '-' },
  ]
  return (
    <Page title="변경 기록" description="승인과 권한 변경 기록은 관리자도 고치거나 지울 수 없습니다." width="full">
      <QueryView query={query}>{(logs) => <Table data={logs} columns={columns} idKey="id" />}</QueryView>
    </Page>
  )
}
