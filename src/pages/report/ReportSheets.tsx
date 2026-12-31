import { Grid } from '@astryxdesign/core/Grid'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import type { CSSProperties, ReactNode } from 'react'
import { FloorPlan } from '../../components/FloorPlan'
import { Photo } from '../../components/Photo'
import { photoKindLabel, shortDate, statusLabel, todayInSeoul } from '../../domain/format'
import type { DefectView, Floorplan, Status, Unit } from '../../domain/types'
import { pinsOf } from '../resident/pinsOf'

const ROWS_PER_PAGE = 22
const CARDS_PER_PAGE = 6
/** A4를 96dpi로 본 크기 */
export const SHEET_WIDTH = 794
const SHEET_HEIGHT = 1122

const line = '1px solid var(--color-border-emphasized)'
const cell: CSSProperties = { padding: '5px 6px', borderBlockEnd: line, textAlign: 'start', verticalAlign: 'top' }

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))

const nameOf = (d: DefectView) => (d.unit ? `${d.unit.dong}-${d.unit.ho}` : '공용부')
const placeOf = (d: DefectView) => (d.placeDetail ? `${d.space} (${d.placeDetail})` : d.space)

function StatusMark({ status }: { status: Status }) {
  // 흑백으로 뽑아도 구분되도록 모양도 다르게 쓴다.
  return (
    <HStack gap={1} vAlign="center">
      <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden>
        {status === 'done' ? <rect x={1} y={1} width={10} height={10} /> : <circle cx={6} cy={6} r={5} fill="none" stroke="currentColor" strokeWidth={1.5} />}
        {status === 'doing' && <path d="M6 1A5 5 0 0 1 6 11z" />}
      </svg>
      <Text size="sm" weight="bold" textWrap="nowrap">
        {statusLabel[status]}
      </Text>
    </HStack>
  )
}

function Sheet({ title, page, pages, zoom, children }: { title: string; page: number; pages: number; zoom: number; children: ReactNode }) {
  return (
    <VStack
      className="report-sheet"
      gap={4}
      style={{
        width: SHEET_WIDTH,
        height: SHEET_HEIGHT,
        padding: 40,
        zoom,
        overflow: 'hidden',
        background: 'var(--color-background-surface)',
        boxShadow: 'var(--shadow-med)',
      }}
    >
      <HStack style={{ borderBlockEnd: line, paddingBlockEnd: 8 }}>
        <StackItem size="fill">
          <Text size="sm" weight="semibold">
            {title}
          </Text>
        </StackItem>
        <Text size="sm">
          출력일 {shortDate(todayInSeoul())} · {page} / {pages}쪽
        </Text>
      </HStack>
      <StackItem size="fill">{children}</StackItem>
    </VStack>
  )
}

/** 여러 세대를 묶은 리포트의 표지. 세대는 동별로, 공용부는 장소별로 센다. */
function GroupCounts({ defects }: { defects: DefectView[] }) {
  const groups = Map.groupBy(defects, (d) => (d.unit ? `${d.unit.dong}동` : d.space))
  const heads = ['구분', '전체', '미처리', '처리 중', '완료']
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
      <thead>
        <tr>
          {heads.map((head) => (
            <th key={head} style={cell}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...groups].map(([name, rows]) => (
          <tr key={name}>
            <td style={{ ...cell, fontWeight: 700 }}>{name}</td>
            <td style={cell}>{rows.length}</td>
            {(['open', 'doing', 'done'] as const).map((status) => (
              <td key={status} style={cell}>
                {rows.filter((d) => d.status === status).length}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Cover({ title, defects, unit, plan }: { title: string; defects: DefectView[]; unit: Unit | null; plan: Floorplan | null }) {
  const count = (status: Status) => defects.filter((d) => d.status === status).length
  const figures: [string, number][] = [
    ['전체', defects.length],
    ['미처리', count('open')],
    ['처리 중', count('doing')],
    ['완료', count('done')],
  ]
  return (
    <VStack gap={6}>
      <VStack gap={1}>
        <Heading level={1} type="display-3">
          하자 점검 리포트
        </Heading>
        <Text size="lg">
          {title}
          {unit?.planType ? ` · ${unit.planType}` : ''}
        </Text>
      </VStack>
      <Grid columns={4} gap={0} style={{ borderBlock: '2px solid var(--color-text-primary)' }}>
        {figures.map(([label, value]) => (
          <VStack key={label} padding={3} gap={0.5}>
            <Text size="sm">{label}</Text>
            <Text type="display-2" hasTabularNumbers>
              {value}
            </Text>
          </VStack>
        ))}
      </Grid>
      {!unit && <GroupCounts defects={defects} />}
      {plan && (
        <VStack gap={2}>
          <Heading level={2}>하자 위치</Heading>
          <FloorPlan plan={plan} mirrored={unit?.mirrored ?? false} pins={pinsOf(defects)} label="하자 위치 도면" />
          <Text size="sm">도면 번호는 뒤쪽 목록과 상세 카드의 번호와 같습니다. 동그라미는 남은 하자, 네모는 완료된 하자입니다.</Text>
        </VStack>
      )}
    </VStack>
  )
}

function DefectRows({ defects, showUnit }: { defects: DefectView[]; showUnit: boolean }) {
  const heads = ['번호', ...(showUnit ? ['동·호수'] : []), '공간', '부위', '증상', '공종', '내용', '상태', '발견일', '등록일', '수정일', '완료일']
  return (
    <VStack gap={3}>
      <Heading level={2}>하자 목록</Heading>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 11, lineHeight: 1.4, borderBlockStart: '2px solid var(--color-text-primary)' }}>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} style={{ ...cell, whiteSpace: 'nowrap' }}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {defects.map((d) => {
            const dates = [d.foundOn, d.createdOn, d.updatedOn, d.doneOn].map((date) => (date ? shortDate(date.slice(2)) : '-'))
            return (
              <tr key={d.id}>
                <td style={{ ...cell, fontWeight: 700 }}>{d.no}</td>
                {showUnit && <td style={{ ...cell, whiteSpace: 'nowrap' }}>{nameOf(d)}</td>}
                <td style={cell}>{placeOf(d)}</td>
                <td style={cell}>{d.part}</td>
                <td style={cell}>{d.symptom}</td>
                <td style={cell}>{d.trade || '모름'}</td>
                <td style={cell}>{d.note.length > 40 ? `${d.note.slice(0, 40)}…` : d.note}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>{statusLabel[d.status]}</td>
                {dates.map((date, i) => (
                  <td key={heads[heads.length - 4 + i]} style={{ ...cell, whiteSpace: 'nowrap' }}>
                    {date}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </VStack>
  )
}

function DefectCard({ defect: d, plan, showUnit }: { defect: DefectView; plan: Floorplan | null; showUnit: boolean }) {
  const photos = d.photos.filter((p) => p.kind !== 'done').slice(0, 2)
  const donePhoto = d.photos.find((p) => p.kind === 'done')
  const hiddenPhotos = d.photos.length - photos.length - (donePhoto ? 1 : 0)
  return (
    <VStack gap={2} style={{ border: line, borderRadius: 6, padding: 10, height: 322, overflow: 'hidden' }}>
      <HStack gap={2} vAlign="center">
        <Text size="xl" weight="bold">
          {d.no}
        </Text>
        <StackItem size="fill">
          <Text weight="bold" size="sm" maxLines={1} hasTruncateTooltip={false}>
            {placeOf(d)} · {d.part} · {d.symptom}
          </Text>
        </StackItem>
        <StatusMark status={d.status} />
      </HStack>
      <Grid columns={2} gap={2}>
        {photos.map((photo) => (
          <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} />
        ))}
      </Grid>
      {hiddenPhotos > 0 && (
        <Text size="xsm" weight="bold">
          사진 {hiddenPhotos}장 더 있음
        </Text>
      )}
      <HStack gap={2}>
        <StackItem size="fill">
          <VStack gap={0.5}>
            <Text size="sm" maxLines={3} hasTruncateTooltip={false}>
              {d.note || '설명 없음'}
            </Text>
            <Text size="xsm">
              {showUnit ? `${nameOf(d)} · ` : ''}공종 {d.trade || '모름'}
            </Text>
            <Text size="xsm">
              발견 {shortDate(d.foundOn)} · 등록 {shortDate(d.createdOn)}
            </Text>
            <Text size="xsm">
              수정 {shortDate(d.updatedOn)} · 완료 {shortDate(d.doneOn)}
            </Text>
          </VStack>
        </StackItem>
        {donePhoto ? (
          <VStack width={150} style={{ flexShrink: 0 }}>
            <Photo photo={donePhoto} alt="완료 후" />
          </VStack>
        ) : (
          plan &&
          d.pin && (
            <VStack width={150} style={{ flexShrink: 0 }}>
              <FloorPlan plan={plan} mirrored={d.unit?.mirrored ?? false} pins={pinsOf([d])} pinSize={8} label="도면 위치" />
            </VStack>
          )
        )}
      </HStack>
    </VStack>
  )
}

type Props = {
  title: string
  defects: DefectView[]
  /** 한 세대만 담은 리포트일 때만 표지에 도면을 넣는다. */
  unit: Unit | null
  plans: Partial<Record<string, Floorplan | null>>
  zoom: number
}

export function ReportSheets({ title, defects, unit, plans, zoom }: Props) {
  const planOf = (target: Unit | null) => (target?.planType && plans[target.planType]) || null
  const showUnit = !unit
  const contents = [
    <Cover key="cover" title={title} defects={defects} unit={unit} plan={planOf(unit)} />,
    ...chunk(defects, ROWS_PER_PAGE).map((rows, i) => <DefectRows key={`rows-${i}`} defects={rows} showUnit={showUnit} />),
    ...chunk(defects, CARDS_PER_PAGE).map((cards, i) => (
      <Grid key={`cards-${i}`} columns={2} gap={3}>
        {cards.map((defect) => (
          <DefectCard key={defect.id} defect={defect} plan={planOf(defect.unit)} showUnit={showUnit} />
        ))}
      </Grid>
    )),
  ]
  return contents.map((content, i) => (
    <Sheet key={content.key} title={`하자 점검 리포트 · ${title}`} page={i + 1} pages={contents.length} zoom={zoom}>
      {content}
    </Sheet>
  ))
}
