import { Grid } from '@astryxdesign/core/Grid'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import type { CSSProperties, ReactNode } from 'react'
import { FloorPlan } from '../../components/FloorPlan'
import { StatusLabel } from '../../components/labels'
import { Photo } from '../../components/Photo'
import { StatusLegend } from '../../components/StatusLegend'
import { partName, photoKindLabel, shortDate, statusLabel, symptomName, unitName } from '../../domain/format'
import type { DefectView, Floorplan, Status, Unit } from '../../domain/types'
import { pinsOf } from '../resident/pinsOf'
import { CELL_PADDING, COLUMN, FONT, LINE, nameOf, noteOf, paginateRows, placeOf, titleOf, tradeOf } from './defectRows'

const SITE_NAME = '루시안트'
const CARDS_PER_PAGE = 6
/** A4를 96dpi로 본 크기 */
export const SHEET_WIDTH = 794
const SHEET_HEIGHT = 1122
/** 59C처럼 세로로 긴 도면이 첫 장 밖으로 잘리지 않게 한다. */
const COVER_PLAN_MAX_HEIGHT = 520

const line = '1px solid var(--color-border-emphasized)'
const cell: CSSProperties = { padding: 4, fontWeight: 400, borderBlockEnd: line, textAlign: 'start', verticalAlign: 'top' }

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))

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
          <Text size="sm">
            {title}
          </Text>
        </StackItem>
        <Text size="sm">
          {page} / {pages}쪽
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
            <td style={cell}>{name}</td>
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

/** 관리센터의 종이 접수증 머리 칸. 빈칸은 출력한 뒤 손으로 적으며, 적은 내용은 사이트에 저장하지 않는다. */
function ReceiptFields({ unit }: { unit: Unit }) {
  const box: CSSProperties = { border: line, padding: '0 8px', fontWeight: 400, height: 48, textAlign: 'start' }
  const head: CSSProperties = { ...box, width: 84, whiteSpace: 'nowrap', background: 'var(--color-background-muted)' }
  const rows = [
    ['현장명', SITE_NAME, '고객명', ''],
    ['동·호수', unitName(unit), '연락처', ''],
    ['접수일', '', '입주 상태', '□ 키불출   □ 입주   □ 미입주'],
  ]
  return (
    <table aria-label="접수 정보" style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%', fontSize: 14 }}>
      <tbody>
        {rows.map(([leftName, left, rightName, right]) => (
          <tr key={leftName}>
            <th scope="row" style={head}>
              {leftName}
            </th>
            <td style={box}>{left}</td>
            <th scope="row" style={head}>
              {rightName}
            </th>
            <td style={{ ...box, whiteSpace: 'pre' }}>{right}</td>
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
          {SITE_NAME} {title}
          {unit?.planType ? ` · ${unit.planType}` : ''}
        </Text>
      </VStack>
      {unit && <ReceiptFields unit={unit} />}
      <Grid columns={4} gap={0} style={{ borderBlock: '2px solid var(--color-text-primary)' }}>
        {figures.map(([label, value]) => (
          <VStack key={label} padding={3} gap={1}>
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
          <StatusLegend />
          <VStack width="100%" style={{ maxWidth: (COVER_PLAN_MAX_HEIGHT * plan.view[2]) / plan.view[3], alignSelf: 'center' }}>
            <FloorPlan plan={plan} mirrored={unit?.mirrored ?? false} pins={pinsOf(defects)} overlapMode="spread" label="하자 위치 도면" />
          </VStack>
          <Text size="sm">도면 번호는 뒤쪽 목록과 상세 카드의 번호와 같습니다.</Text>
        </VStack>
      )}
    </VStack>
  )
}

function DefectRows({ defects, showUnit }: { defects: DefectView[]; showUnit: boolean }) {
  const box: CSSProperties = { ...cell, padding: `${CELL_PADDING.block}px ${CELL_PADDING.inline}px` }
  // 한 줄인 칸이 두 줄인 하자 내용 옆에서 떠 보이지 않게 위아래 가운데에 맞춘다.
  const middle: CSSProperties = { ...box, verticalAlign: 'middle' }
  const title: CSSProperties = { fontSize: FONT.title, lineHeight: `${LINE.title}px` }
  const note: CSSProperties = { fontSize: FONT.note, lineHeight: `${LINE.note}px` }
  const side: CSSProperties = { ...middle, fontSize: FONT.note, lineHeight: `${LINE.title}px`, whiteSpace: 'nowrap' }
  const meta: CSSProperties = { fontSize: FONT.meta, lineHeight: `${LINE.meta}px`, color: 'var(--color-text-secondary)' }
  const heads: [string, number][] = [
    ['번호', COLUMN.no],
    [showUnit ? '공간 · 동·호수' : '공간', COLUMN.space],
    ['하자 내용', COLUMN.defect],
    ['상태', COLUMN.status],
    ['점검일', COLUMN.date],
  ]
  return (
    <VStack gap={3}>
      <Heading level={2}>하자 목록</Heading>
      <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%', borderBlockStart: '2px solid var(--color-text-primary)' }}>
        <thead>
          <tr>
            {heads.map(([head, width], i) => (
              <th key={head} style={{ ...box, ...meta, width, whiteSpace: 'nowrap', textAlign: i === 0 ? 'center' : 'start' }}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {defects.map((d) => (
            <tr key={d.id}>
              <td style={{ ...middle, ...title, textAlign: 'center' }}>{d.no}</td>
              <td style={middle}>
                <p style={{ ...title, margin: 0, fontWeight: 600 }}>{placeOf(d)}</p>
                {showUnit && <p style={{ ...meta, margin: 0, whiteSpace: 'nowrap' }}>{nameOf(d)}</p>}
              </td>
              <td style={box}>
                <p style={{ ...title, margin: 0, fontWeight: 600 }}>
                  {titleOf(d)} <span style={{ ...meta, fontWeight: 400, marginInlineStart: 4 }}>{tradeOf(d)}</span>
                </p>
                <p style={{ ...note, margin: 0 }}>{noteOf(d)}</p>
              </td>
              <td style={side}>{statusLabel[d.status]}</td>
              <td style={side}>{shortDate(d.foundOn)}</td>
            </tr>
          ))}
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
    <VStack gap={2} style={{ border: line, borderRadius: 'var(--radius-container)', padding: 8, height: 324, overflow: 'hidden' }}>
      <HStack gap={2} vAlign="center">
        <Text size="xl">
          {d.no}
        </Text>
        <StackItem size="fill">
          <Text size="sm" maxLines={1} hasTruncateTooltip={false}>
            {placeOf(d)} · {partName(d)} · {symptomName(d)}
          </Text>
        </StackItem>
        <StatusLabel status={d.status} />
      </HStack>
      <Grid columns={2} gap={2}>
        {photos.map((photo) => (
          <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} />
        ))}
      </Grid>
      {hiddenPhotos > 0 && (
        <Text size="xsm">
          사진 {hiddenPhotos}장 더 있음
        </Text>
      )}
      <HStack gap={2}>
        <StackItem size="fill">
          <VStack gap={1}>
            <Text size="sm" maxLines={3} hasTruncateTooltip={false}>
              {d.note || '설명 없음'}
            </Text>
            <Text size="xsm">
              {showUnit ? `${nameOf(d)} · ` : ''}공종 {d.trade || '모름'}
            </Text>
            <Text size="xsm">
              점검 {shortDate(d.foundOn)} · 등록 {shortDate(d.createdOn)}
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
    ...paginateRows(defects, showUnit).map((rows, i) => <DefectRows key={`rows-${i}`} defects={rows} showUnit={showUnit} />),
    ...chunk(defects, CARDS_PER_PAGE).map((cards, i) => (
      <Grid key={`cards-${i}`} columns={2} gap={3}>
        {cards.map((defect) => (
          <DefectCard key={defect.id} defect={defect} plan={planOf(defect.unit)} showUnit={showUnit} />
        ))}
      </Grid>
    )),
  ]
  return contents.map((content, i) => (
    <Sheet key={content.key} title={`${SITE_NAME} 하자 점검 리포트 · ${title}`} page={i + 1} pages={contents.length} zoom={zoom}>
      {content}
    </Sheet>
  ))
}
