import { Banner } from '@astryxdesign/core/Banner'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { Grid } from '@astryxdesign/core/Grid'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { StatusTiles } from '../../components/StatusTiles'

const GB = 1_000_000_000
const FREE_BYTES = 10 * GB
const WARN_BYTES = 8 * GB

function QueueCard({ title, count, href, hint }: { title: string; count: number; href: string; hint: string }) {
  return (
    <ClickableCard label={`${title} ${count}건`} href={href} padding={5} variant={count > 0 ? 'yellow' : 'default'}>
      <VStack gap={1}>
        <Text weight="semibold">{title}</Text>
        <Text type="display-2" hasTabularNumbers>
          {count}
        </Text>
        <Text>{count > 0 ? hint : '기다리는 건이 없습니다'}</Text>
      </VStack>
    </ClickableCard>
  )
}

export function AdminHomePage() {
  const query = useQuery('admin-home', (api) => api.adminSummary())
  return (
    <Page title="관리자 홈">
      <QueryView query={query}>
        {(summary) => (
          <VStack gap={8}>
            <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
              <QueueCard title="회원 승인 대기" count={summary.waitingMembers} href={paths.adminMembers} hint="이름과 동·호수를 확인해 주세요" />
              <QueueCard title="공용부 글 승인 대기" count={summary.waitingCommon} href={paths.adminCommon} hint="승인하면 모든 입주민에게 공개됩니다" />
            </Grid>
            <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
              <VStack gap={3}>
                <Heading level={2}>세대 하자</Heading>
                <StatusTiles counts={summary.unit} hrefOf={(status) => `${paths.adminDefects}?status=${status}`} />
              </VStack>
              <VStack gap={3}>
                <Heading level={2}>공용부 하자</Heading>
                <StatusTiles counts={summary.common} hrefOf={() => paths.adminCommon} />
              </VStack>
            </Grid>
            <VStack gap={3} maxWidth={520}>
              <Heading level={2}>사진 저장 공간</Heading>
              <ProgressBar
                label="무료 10 GB 중 사용량"
                value={summary.photoBytes}
                max={FREE_BYTES}
                hasValueLabel
                formatValueLabel={(value) => `${(value / GB).toFixed(2)} GB`}
                marks={[{ value: WARN_BYTES, label: '경고 기준 8 GB' }]}
              />
              {summary.photoBytes >= WARN_BYTES && (
                <Banner status="warning" title="무료 한도에 가까워졌습니다" description="10 GB를 넘으면 멈추지 않고 요금이 나옵니다." />
              )}
            </VStack>
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
