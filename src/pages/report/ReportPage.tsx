import { Button } from '@astryxdesign/core/Button'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Icon } from '@astryxdesign/core/Icon'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useQuery } from '../../api/context'
import type { Api } from '../../api/types'
import { paths } from '../../app/paths'
import { QueryView } from '../../components/Page'
import { StatusFilter, type StatusFilterValue } from '../../components/StatusFilter'
import { unitName } from '../../domain/format'
import { pageTitleForPath, useRouteHeadingFocus } from '../../components/usePageTitle'
import { HelpButton } from '../../help/HelpButton'
import type { DefectView, Floorplan, PlanType } from '../../domain/types'
import { ReportSheets, SHEET_WIDTH } from './ReportSheets'

type ReportData = { defects: DefectView[]; plans: Partial<Record<PlanType, Floorplan | null>> }

async function withPlans(api: Api, defects: DefectView[]): Promise<ReportData> {
  const types = [...new Set(defects.flatMap((d) => d.unit?.planType ?? []))]
  const plans = await Promise.all(types.map(async (type) => [type, await api.floorplan(type)] as const))
  return { defects, plans: Object.fromEntries(plans) }
}

/** 종이 폭보다 좁은 화면에서는 줄여서 보여준다. 인쇄할 때는 index.css가 원래 크기로 되돌린다. */
function useSheetZoom() {
  const ref = useRef<HTMLElement>(null)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setZoom(Math.min(1, entry.contentRect.width / SHEET_WIDTH)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return { ref, zoom }
}

type FrameProps = { backHref: string; filters: ReactNode; title: string; data: ReportData; defects: DefectView[]; isSingleUnit: boolean }

function ReportFrame({ backHref, filters, title, data, defects, isSingleUnit }: FrameProps) {
  const { pathname } = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useRouteHeadingFocus(headingRef, pageTitleForPath(pathname))
  const { ref, zoom } = useSheetZoom()
  const isNarrow = useMediaQuery('(max-width: 480px)')
  const backButton = (
    <Button className="flush-start" label="돌아가기" href={backHref} variant="ghost" size={isNarrow ? 'sm' : 'md'} icon={<Icon icon="chevronLeft" size="sm" />} />
  )
  const unit = isSingleUnit ? (data.defects[0]?.unit ?? null) : null
  const ordered = defects.toSorted((a, b) => (a.unit?.dong ?? 0) - (b.unit?.dong ?? 0) || (a.unit?.ho ?? 0) - (b.unit?.ho ?? 0) || a.no - b.no)
  return (
    <VStack role="main">
      <VStack
        className="no-print"
        hAlign="center"
        padding={4}
        style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--color-background-surface)', borderBlockEnd: '1px solid var(--color-border-emphasized)' }}
      >
        {/* 상단의 양 끝을 아래 종이의 양 끝과 맞춘다. 휴대폰에서는 돌아가기를 윗줄로 올려 제목과 인쇄 버튼을 한 줄에 둔다. */}
        <HStack gap={isNarrow ? 2 : 3} wrap="wrap" vAlign="center" width="100%" maxWidth={SHEET_WIDTH}>
          {isNarrow ? <HStack width="100%">{backButton}</HStack> : backButton}
          <StackItem size="fill">
            <HStack gap={2} vAlign="center">
              <Heading ref={headingRef} tabIndex={-1} className="route-focus-target" level={1}>
                리포트
              </Heading>
              <HelpButton title="리포트" isQuiet />
            </HStack>
          </StackItem>
          <Button label="인쇄 또는 PDF 저장" variant="primary" isDisabled={ordered.length === 0} onClick={() => window.print()} />
        </HStack>
      </VStack>
      <VStack ref={ref} hAlign="center" gap={5} className="report-area" style={{ margin: 16 }}>
        <HStack className="no-print" gap={2} wrap="wrap" vAlign="center" width="100%" maxWidth={SHEET_WIDTH}>
          {filters}
        </HStack>
        {ordered.length === 0 ? (
          <EmptyState headingLevel={2} title="조건에 맞는 하자가 없습니다" />
        ) : (
          <ReportSheets title={unit ? unitName(unit) : title} defects={ordered} unit={unit} plans={data.plans} zoom={zoom} />
        )}
      </VStack>
    </VStack>
  )
}

export function UnitReportPage() {
  const query = useQuery('report', async (api) => withPlans(api, await api.listDefects()))
  const [status, setStatus] = useState<StatusFilterValue>('all')
  return (
    <QueryView query={query}>
      {(data) => (
        <ReportFrame
          backHref={paths.home}
          title="우리 집"
          data={data}
          defects={data.defects.filter((d) => status === 'all' || d.status === status)}
          isSingleUnit
          filters={<StatusFilter size="sm" value={status} onChange={setStatus} />}
        />
      )}
    </QueryView>
  )
}

const ALL = 'all'
const COMMON = 'common'
const dongTarget = (dong: number) => `dong-${dong}`

export function AdminReportPage() {
  const query = useQuery('admin-report', async (api) => {
    const [units, common] = await Promise.all([api.adminDefects(), api.adminCommon()])
    return withPlans(api, [...units, ...common.filter((d) => d.review === 'approved')])
  })
  const [status, setStatus] = useState<StatusFilterValue>('all')
  const [target, setTarget] = useState(ALL)
  return (
    <QueryView query={query}>
      {(data) => {
        const units = new Map(data.defects.flatMap((d) => (d.unit ? [[d.unit.id, unitName(d.unit)]] : [])))
        const dongs = [...new Set(data.defects.flatMap((d) => d.unit?.dong ?? []))].sort((x, y) => x - y)
        const dong = dongs.find((value) => dongTarget(value) === target)
        const inTarget = data.defects.filter((d) =>
          target === ALL
            ? d.scope === 'unit'
            : target === COMMON
              ? d.scope === 'common'
              : d.unit?.id === target || (d.unit && dongTarget(d.unit.dong) === target),
        )
        return (
          <ReportFrame
            backHref={paths.admin}
            title={dong ? `${dong}동 전체` : target === COMMON ? '공용부' : '전체 세대'}
            data={{ ...data, defects: inTarget }}
            defects={inTarget.filter((d) => status === 'all' || d.status === status)}
            isSingleUnit={units.has(target)}
            filters={
              <>
                <Selector
                  label="대상"
                  isLabelHidden
                  size="sm"
                  width={170}
                  value={target}
                  onChange={(value) => setTarget(value ?? ALL)}
                  options={[
                    { value: ALL, label: '전체 세대' },
                    { value: COMMON, label: '공용부' },
                    ...dongs.map((value) => ({ value: dongTarget(value), label: `${value}동 전체` })),
                    ...[...units].map(([value, label]) => ({ value, label })),
                  ]}
                />
                <StatusFilter size="sm" value={status} onChange={setStatus} />
              </>
            }
          />
        )
      }}
    </QueryView>
  )
}
