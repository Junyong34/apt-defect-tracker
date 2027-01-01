import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Link } from '@astryxdesign/core/Link'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { FloorPlan } from '../../components/FloorPlan'
import { Page, QueryView } from '../../components/Page'
import type { DefectView } from '../../domain/types'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'

const hrefOf = (defect: DefectView) => paths.commonDefect(defect.id)

function CommonFrame({ tab, description, newHref, children }: { tab: string; description: string; newHref: string; children: ReactNode }) {
  const navigate = useNavigate()
  const planType = useQuery('my-type', async (api) => (await api.me()).unit?.planType ?? null).data
  return (
    <Page title="공용부 하자" description={description} actions={<Button label="하자 올리기" variant="primary" size="lg" href={newHref} />}>
      <HStack>
        <StackItem size="fill">
          <TabList value={tab} onChange={(path) => navigate(path)} edge="outsetStart" hasDivider>
            <Tab value={paths.common} label="아파트 시설" />
            <Tab value={paths.commonType} label={planType ? `${planType} 타입` : '우리 타입'} />
            <Tab value={paths.commonMine} label="내가 올린 글" />
          </TabList>
        </StackItem>
      </HStack>
      {children}
    </Page>
  )
}

export function CommonPage() {
  const query = useQuery('common', (api) => api.listCommon())
  return (
    <CommonFrame tab={paths.common} description="주차장, 엘리베이터처럼 모두가 함께 쓰는 곳의 하자입니다." newHref={paths.commonNew}>
      <QueryView query={query}>
        {(defects) => (
          <DefectList
            defects={defects}
            hrefOf={hrefOf}
            emptyTitle="공개된 공용부 하자가 없습니다"
            emptyDescription="올린 글은 관리자가 승인하면 모두에게 공개됩니다."
          />
        )}
      </QueryView>
    </CommonFrame>
  )
}

export function TypePage() {
  const navigate = useNavigate()
  const query = useQuery('type', async (api) => {
    const [home, defects] = await Promise.all([loadHome(api), api.listType()])
    return { ...home, defects: defects.toSorted((a, b) => b.households - a.households) }
  })
  return (
    <CommonFrame tab={paths.commonType} description="평면이 같은 집끼리 집 안의 같은 하자를 비교합니다. 같은 타입 입주민에게만 보입니다." newHref={paths.commonTypeNew}>
      <QueryView query={query}>
        {({ unit, plan, defects }) => (
          <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
            {plan && defects.length > 0 && (
              <VStack gap={2}>
                <Card padding={0}>
                  <FloorPlan
                    plan={plan}
                    mirrored={unit?.mirrored ?? false}
                    pins={pinsOf(defects)}
                    overlapMode="cluster"
                    hasZoomControls
                    label={`${plan.type} 이웃이 올린 하자 위치`}
                    onPinClick={(id) => navigate(paths.commonDefect(id))}
                  />
                </Card>
                <Text type="supporting">번호를 누르면 글이 열립니다. 도면 방향은 우리 집에 맞췄습니다.</Text>
              </VStack>
            )}
            <DefectList
              defects={defects}
              hrefOf={hrefOf}
              emptyTitle={unit?.planType ? `${unit.planType} 이웃이 올린 하자가 없습니다` : '평면 타입이 아직 확인되지 않았습니다'}
              emptyDescription={unit?.planType ? '올린 글은 관리자가 승인하면 같은 타입 입주민에게 공개됩니다.' : '관리자가 호수와 타입을 확인하면 볼 수 있습니다.'}
            />
          </Grid>
        )}
      </QueryView>
    </CommonFrame>
  )
}

export function MyPostsPage() {
  const query = useQuery('my-posts', (api) => api.listMyPosts())
  return (
    <CommonFrame tab={paths.commonMine} description="내가 올린 시설 글과 타입 글입니다." newHref={paths.commonNew}>
      <QueryView query={query}>
        {(defects) => <DefectList defects={defects} showReview hrefOf={hrefOf} emptyTitle="올린 글이 없습니다" />}
      </QueryView>
      <Text>
        <Link href={paths.defectsDeleted}>지운 글 보기</Link>
      </Text>
    </CommonFrame>
  )
}
