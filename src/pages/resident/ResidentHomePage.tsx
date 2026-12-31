import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Link } from '@astryxdesign/core/Link'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import { StatusLegend } from '../../components/StatusLegend'
import { StatusTiles } from '../../components/StatusTiles'
import { unitName } from '../../domain/format'
import { RegisterButtons } from './RegisterButtons'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'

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
  const query = useQuery('resident-home', async (api) => {
    const [home, defects, common] = await Promise.all([loadHome(api), api.listDefects(), api.listCommon()])
    return { ...home, defects, common }
  })
  const data = query.data

  return (
    <Page
      title={data?.unit ? unitName(data.unit) : '홈'}
      actions={data?.unit && <RegisterButtons />}
    >
      <QueryView query={query}>
        {({ unit, plan, defects, common }) => {
          const count = (status: string) => defects.filter((d) => d.status === status).length
          const commonSection = (
            <VStack gap={3} maxWidth={unit && plan ? undefined : 720}>
              <SectionHeading title="최근 공용부 하자" actionLabel="공용부 전체 보기" href={paths.common} />
              <DefectList defects={common.slice(0, 3)} hrefOf={(d) => paths.commonDefect(d.id)} emptyTitle="공개된 공용부 하자가 없습니다" />
            </VStack>
          )
          return (
            <VStack gap={6}>
              {unit ? (
                <StatusTiles
                  scopeLabel="우리 집 하자"
                  counts={{ open: count('open'), doing: count('doing'), done: count('done') }}
                  hrefOf={(status) => `${paths.defects}?status=${status}`}
                />
              ) : (
                <EmptyState
                  headingLevel={2}
                  isCompact
                  title="연결된 호수가 없습니다"
                  description="내 정보에서 동·호수를 신청하면 우리 집 하자를 등록할 수 있습니다."
                  actions={<Button label="내 정보에서 동·호수 확인" href={paths.me} />}
                />
              )}
              {unit && plan ? (
                <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
                  <VStack gap={3}>
                    <SectionHeading title="도면에서 보기" actionLabel="도면과 목록 보기" href={paths.floorplan} />
                    <StatusLegend />
                    <Card padding={0}>
                      <FloorPlan
                        plan={plan}
                        mirrored={unit.mirrored}
                        pins={pinsOf(defects)}
                        pinSize={11}
                        label="우리 집 도면"
                        onPinClick={(id) => navigate(paths.defect(id))}
                      />
                    </Card>
                  </VStack>
                  {commonSection}
                </Grid>
              ) : (
                commonSection
              )}
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
