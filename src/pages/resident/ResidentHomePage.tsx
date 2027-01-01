import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Link } from '@astryxdesign/core/Link'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { StatusLegend } from '../../components/StatusLegend'
import { StatusTiles } from '../../components/StatusTiles'
import { unitName } from '../../domain/format'
import { roomCountsOf, statusCountsOf, summarizeSpaces } from './defectFilters'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'
import { RegisterButtons } from './RegisterButtons'

const MAX_HOME_SPACES = 6
/** 홈의 작은 미리보기 도면에서 번호가 너무 겹치지 않게 공간별 건수 보기를 기본으로 전환하는 기준 */
const DENSE_PIN_LIMIT = 24

function SectionHeading({ title, actionLabel, href }: { title: string; actionLabel: string; href: string }): ReactNode {
  return (
    <HStack gap={2} vAlign="center" wrap="wrap">
      <StackItem size="fill" style={{ minWidth: 'min(100%, 11rem)' }}>
        <Heading level={2}>{title}</Heading>
      </StackItem>
      <Link href={href} className="standalone-link" style={{ flexShrink: 0 }}>
        {actionLabel}
      </Link>
    </HStack>
  )
}

export function ResidentHomePage() {
  const navigate = useNavigate()
  const [mapMode, setMapMode] = useState<'auto' | 'counts' | 'pins'>('auto')
  const query = useQuery('resident-home', async (api) => {
    const [home, defects, common] = await Promise.all([loadHome(api), api.listDefects(), api.listCommon()])
    return { ...home, defects, common }
  })
  const data = query.data

  return (
    <Page title={data?.unit ? unitName(data.unit) : '홈'} actions={data?.unit && <RegisterButtons />}>
      <QueryView query={query}>
        {({ unit, plan, defects, common }) => {
          const counts = statusCountsOf(defects)
          const total = defects.length
          const donePercent = total > 0 ? Math.round((counts.done / total) * 100) : 0
          const pins = pinsOf(defects)
          const unplaced = total - pins.length
          const spaceSummaries = summarizeSpaces(defects)
          const roomCounts = roomCountsOf(defects)
          const hasDensePins = pins.length > DENSE_PIN_LIMIT
          const effectiveMapMode =
            pins.length === 0
              ? 'counts'
              : mapMode === 'auto'
                ? hasDensePins
                  ? 'counts'
                  : 'pins'
                : mapMode
          const showsRoomCounts = total > 0 && effectiveMapMode === 'counts'
          const topSpaces = spaceSummaries.slice(0, MAX_HOME_SPACES)
          const extraSpaceCount = Math.max(0, spaceSummaries.length - topSpaces.length)
          const placeHref = `${paths.floorplan}?pin=unplaced&place=1`

          const spaceSection =
            unit && spaceSummaries.length > 0 ? (
              <VStack gap={3}>
                <SectionHeading title="공간별 우리 집 하자" actionLabel="공간별 전체 보기" href={`${paths.defects}?view=grouped`} />
                <Grid columns={{ minWidth: 148, max: plan ? 2 : 3 }} gap={2}>
                  {topSpaces.map((item) => (
                    <ClickableCard
                      key={item.space}
                      label={`${item.space} 하자 ${item.total}건 보기`}
                      href={`${paths.defects}?space=${encodeURIComponent(item.space)}`}
                      padding={3}
                    >
                      <VStack gap={1}>
                        <HStack gap={2} vAlign="center" hAlign="between">
                          <Text weight="semibold">{item.space}</Text>
                          <Text weight="semibold" color="accent" hasTabularNumbers>
                            {item.total}건
                          </Text>
                        </HStack>
                        <Text type="supporting" hasTabularNumbers>
                          미처리 {item.open}
                          {item.doing > 0 ? ` · 처리 중 ${item.doing}` : ''}
                          {item.done > 0 ? ` · 완료 ${item.done}` : ''}
                        </Text>
                      </VStack>
                    </ClickableCard>
                  ))}
                </Grid>
                {extraSpaceCount > 0 && (
                  <Text type="supporting">외 {extraSpaceCount}개 공간은 공간별 전체 보기에서 확인할 수 있습니다.</Text>
                )}
              </VStack>
            ) : null

          const commonSection = (
            <VStack gap={3} maxWidth={unit && plan && !spaceSection ? undefined : 720}>
              <SectionHeading title="최근 공용부 하자" actionLabel="공용부 전체 보기" href={paths.common} />
              <DefectList
                defects={common.slice(0, 3)}
                hrefOf={(d) => paths.commonDefect(d.id)}
                emptyTitle="공개된 공용부 하자가 없습니다"
                emptyDescription="주차장·엘리베이터처럼 함께 쓰는 곳의 하자를 올리면 관리자가 확인한 뒤 공개됩니다."
                emptyAction={<Button label="공용부 하자 올리기" href={paths.commonNew} />}
              />
            </VStack>
          )

          const planSection =
            unit && plan ? (
              <VStack gap={3}>
                <SectionHeading title="도면에서 보기" actionLabel="도면과 목록 보기" href={paths.floorplan} />
                {total > 0 && pins.length === 0 ? (
                  <Banner
                    status="info"
                    title={`도면에 표시하지 않은 하자가 ${unplaced}건 있습니다`}
                    description="방의 숫자를 누르면 그 공간의 하자 목록으로 이동합니다."
                    endContent={<Button label="도면에서 위치 찍기" size="sm" variant="primary" href={placeHref} />}
                  />
                ) : (
                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    {showsRoomCounts ? (
                      <Text type="supporting">방의 숫자를 누르면 그 공간의 하자 목록으로 이동합니다.</Text>
                    ) : (
                      <StatusLegend />
                    )}
                    {hasDensePins && (
                      <SegmentedControl
                        label="도면 표시 방식"
                        size="sm"
                        value={effectiveMapMode}
                        onChange={(next) => setMapMode(next === 'pins' ? 'pins' : 'counts')}
                      >
                        <SegmentedControlItem value="counts" label="공간별 건수" />
                        <SegmentedControlItem value="pins" label="번호 표시" />
                      </SegmentedControl>
                    )}
                  </HStack>
                )}
                <Card padding={0}>
                  <FloorPlan
                    plan={plan}
                    mirrored={unit.mirrored}
                    pins={showsRoomCounts ? [] : pins}
                    roomCounts={showsRoomCounts ? roomCounts : undefined}
                    overlapMode="cluster"
                    pinSize={11}
                    label="우리 집 도면"
                    onPinClick={(id) => navigate(paths.defect(id))}
                    onRoomClick={(room) => navigate(`${paths.defects}?space=${encodeURIComponent(room)}`)}
                  />
                </Card>
                {pins.length > 0 && unplaced > 0 && (
                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    <Text type="supporting">도면에 표시하지 않은 하자가 {unplaced}건 있습니다.</Text>
                    <Link href={placeHref} className="standalone-link">
                      미표시 위치 찍기
                    </Link>
                  </HStack>
                )}
              </VStack>
            ) : null

          return (
            <VStack gap={6}>
              {unit ? (
                <VStack gap={2}>
                  <StatusTiles
                    scopeLabel="우리 집 하자"
                    counts={counts}
                    hrefOf={(status) => `${paths.defects}?status=${status}`}
                  />
                  {total > 0 && (
                    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                      <Text type="supporting" hasTabularNumbers>
                        전체 {total}건 · 완료 {counts.done}건 ({donePercent}%)
                      </Text>
                      <Link href={paths.defects} className="standalone-link">
                        우리 집 전체 보기
                      </Link>
                    </HStack>
                  )}
                </VStack>
              ) : (
                <EmptyState
                  headingLevel={2}
                  isCompact
                  title="연결된 호수가 없습니다"
                  description="내 정보에서 동·호수를 신청하면 우리 집 하자를 등록할 수 있습니다."
                  actions={<Button label="내 정보에서 동·호수 확인" href={paths.me} />}
                />
              )}
              {planSection && spaceSection ? (
                <>
                  <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
                    {planSection}
                    {spaceSection}
                  </Grid>
                  {commonSection}
                </>
              ) : planSection ? (
                <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
                  {planSection}
                  {commonSection}
                </Grid>
              ) : (
                <>
                  {spaceSection}
                  {commonSection}
                </>
              )}
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
