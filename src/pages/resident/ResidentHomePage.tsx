import { Icon } from '@astryxdesign/core/Icon'
import { Button } from '@astryxdesign/core/Button'
import { List, ListItem } from '@astryxdesign/core/List'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Link } from '@astryxdesign/core/Link'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { MapPinPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '../../api/context'
import type { Api } from '../../api/types'
import { paths } from '../../app/paths'
import { ContactList } from '../../components/ContactList'
import { DefectList } from '../../components/DefectList'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { StatusLegend } from '../../components/StatusLegend'
import { StatusLabel } from '../../components/labels'
import { statusLabel, unitName } from '../../domain/format'
import { roomCountsOf, statusCountsOf, summarizeSpaces } from './defectFilters'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'
import { RegisterButtons } from './RegisterButtons'

const MAX_HOME_SPACES = 6
/** 홈의 작은 미리보기 도면에서 번호가 너무 겹치지 않게 공간별 건수 보기를 기본으로 전환하는 기준 */
const DENSE_PIN_LIMIT = 24

/** 연락처를 읽지 못해도 홈의 나머지는 보여준다. */
const loadMainContacts = (api: Api) => api.listContacts().then((all) => all.filter((c) => c.isMain), () => [])

function HomeSection({
  title,
  href,
  action = '전체 보기',
  linkLabel,
  isNarrow,
  children,
}: {
  title: string
  href: string
  action?: string
  linkLabel?: string
  isNarrow: boolean
  children: ReactNode
}) {
  return (
    <VStack role="region" aria-label={title} gap={3} padding={isNarrow ? 3 : 4} className="resident-surface">
      <HStack gap={2} vAlign="center" wrap="wrap" hAlign="between">
        <Heading level={2}>{title}</Heading>
        <Link href={href} label={linkLabel ?? (action === '전체 보기' ? `${title} ${action}` : action)} className="standalone-link">
          {action}
          <Icon icon="chevronRight" size="sm" color="inherit" />
        </Link>
      </HStack>
      {children}
    </VStack>
  )
}

export function ResidentHomePage() {
  const navigate = useNavigate()
  const isNarrow = useMediaQuery('(max-width: 48em)')
  const [mapMode, setMapMode] = useState<'auto' | 'counts' | 'pins'>('auto')
  const query = useQuery('resident-home', async (api) => {
    const [home, defects, common, contacts] = await Promise.all([loadHome(api), api.listDefects(), api.listCommon(), loadMainContacts(api)])
    return { ...home, defects, common, contacts }
  })
  const data = query.data

  return (
    <Page title={data?.unit ? unitName(data.unit) : '홈'} actions={data?.unit && <RegisterButtons />}>
      <QueryView query={query}>
        {({ unit, plan, defects, common, contacts }) => {
          const counts = statusCountsOf(defects)
          const total = defects.length
          const donePercent = total > 0 ? Math.round((counts.done / total) * 100) : 0
          const pins = pinsOf(defects)
          const unplaced = total - pins.length
          const spaceSummaries = summarizeSpaces(defects)
          const roomCounts = roomCountsOf(defects)
          const hasDensePins = pins.length > DENSE_PIN_LIMIT
          const effectiveMapMode = pins.length === 0 ? 'counts' : mapMode === 'auto' ? (hasDensePins ? 'counts' : 'pins') : mapMode
          const showsRoomCounts = total > 0 && effectiveMapMode === 'counts'
          const topSpaces = spaceSummaries.slice(0, MAX_HOME_SPACES)
          const extraSpaceCount = Math.max(0, spaceSummaries.length - topSpaces.length)
          const placeHref = `${paths.floorplan}?pin=unplaced&place=1`

          const spaceSection =
            unit && spaceSummaries.length > 0 ? (
              <HomeSection title="공간별 하자" href={`${paths.defects}?view=grouped`} isNarrow={isNarrow}>
                <List hasDividers edge="flush">
                  {topSpaces.map((item) => (
                    <ListItem
                      key={item.space}
                      href={`${paths.defects}?space=${encodeURIComponent(item.space)}`}
                      label={<Text>{item.space}</Text>}
                      description={`미처리 ${item.open}${item.doing ? ` · 처리 중 ${item.doing}` : ''}${item.done ? ` · 완료 ${item.done}` : ''}`}
                      endContent={
                        <HStack gap={1} vAlign="center">
                          <Text hasTabularNumbers>
                            {item.total}건
                          </Text>
                          <Icon icon="chevronRight" size="sm" color="primary" />
                        </HStack>
                      }
                    />
                  ))}
                </List>
                {extraSpaceCount > 0 && <Text type="supporting">전체 보기에서 나머지 {extraSpaceCount}개 공간을 확인할 수 있습니다.</Text>}
              </HomeSection>
            ) : null

          const commonSection = (
            <HomeSection title="최근 공용부 하자" linkLabel="공용부 전체 보기" href={paths.common} isNarrow={isNarrow}>
              <DefectList
                defects={common.slice(0, 3)}
                hrefOf={(d) => paths.commonDefect(d.id)}
                emptyTitle="공개된 공용부 하자가 없습니다"
                emptyDescription="관리자가 확인한 공용부 하자가 여기에 표시됩니다."
                compactEmpty
                emptyAction={<Button label="공용부 하자 올리기" variant="soft" href={paths.commonNew} />}
              />
            </HomeSection>
          )

          const planSection =
            unit && plan ? (
              <HomeSection title="도면" action="도면과 목록 보기" href={paths.floorplan} isNarrow={isNarrow}>
                <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                  {showsRoomCounts ? (
                    <Text type="supporting">방의 숫자를 누르면 그 공간의 하자 목록으로 이동합니다.</Text>
                  ) : (
                    <StatusLegend compact />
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
                <VStack style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-element)', overflow: 'hidden' }}>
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
                </VStack>
                <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                  <Text type="supporting" hasTabularNumbers>
                    표시 {pins.length}건 · 미표시 {unplaced}건
                  </Text>
                  {defects.some((d) => !d.pin && d.canEdit) && (
                    <Button label="미표시 위치 찍기" icon={<Icon icon={MapPinPlus} size="sm" />} variant="soft" href={placeHref} />
                  )}
                </HStack>
              </HomeSection>
            ) : null

          return (
            <VStack gap={4}>
              {unit ? (
                <HomeSection title="처리 현황" href={paths.defects} isNarrow={isNarrow}>
                  <VStack gap={2}>
                    <Text color="secondary" hasTabularNumbers>
                      전체 {total}건 · 완료 {counts.done}건 ({donePercent}%)
                    </Text>
                    <ProgressBar
                      label="전체 완료율"
                      isLabelHidden
                      value={donePercent}
                      max={100}
                    />
                  </VStack>
                  <VStack className="status-tiles resident-status">
                    <Grid className="status-tiles-grid" columns={3} gap={2}>
                      {(['open', 'doing', 'done'] as const).map((status) => (
                        <Link
                          key={status}
                          display="block"
                          style={{ width: '100%', justifyContent: 'center' }}
                          color="primary"
                          label={`우리 집 하자 ${statusLabel[status]} ${counts[status]}건 보기`}
                          href={`${paths.defects}?status=${status}`}
                        >
                          <VStack className="status-tiles-body" gap={2} paddingBlock={3} paddingInline={3} hAlign="center" width="100%">
                            <StatusLabel status={status} isDecorative />
                            <HStack gap={1} vAlign="end">
                              <Text
                                type="display-3"
                                color={counts[status] > 0 ? 'primary' : 'secondary'}
                                hasTabularNumbers
                              >
                                {counts[status]}
                              </Text>
                              <Text type="supporting" color="secondary">
                                건
                              </Text>
                            </HStack>
                          </VStack>
                        </Link>
                      ))}
                    </Grid>
                  </VStack>
                </HomeSection>
              ) : (
                <VStack className="resident-surface" padding={isNarrow ? 3 : 4}>
                  <EmptyState
                    headingLevel={2}
                    isCompact
                    title="연결된 호수가 없습니다"
                    description="내 정보에서 동·호수를 신청하면 우리 집 하자를 등록할 수 있습니다."
                    actions={<Button label="내 정보에서 동·호수 확인" variant="primary" href={paths.me} />}
                  />
                </VStack>
              )}
              <HomeSection title="주요 연락처" href={paths.contacts} isNarrow={isNarrow}>
                <ContactList label="주요 연락처" contacts={contacts} isCompact />
                {contacts.length === 0 && <Text color="secondary">전체 보기에서 연락처를 찾을 수 있습니다.</Text>}
              </HomeSection>
              <HomeSection title="입주안내문" action="찾아보기" linkLabel="입주안내문 찾아보기" href={paths.moveInGuide} isNarrow={isNarrow}>
                <Text type="supporting">이사, 잔금, 분리수거처럼 궁금한 말로 찾습니다.</Text>
              </HomeSection>
              {planSection && spaceSection ? (
                <>
                  <Grid className="home-pair-grid" columns={{ minWidth: 320, max: 2 }} gap={4}>
                    {planSection}
                    {spaceSection}
                  </Grid>
                  {commonSection}
                </>
              ) : planSection ? (
                <Grid className="home-pair-grid" columns={{ minWidth: 320, max: 2 }} gap={4}>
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
