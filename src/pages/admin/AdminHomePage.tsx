import { Banner } from '@astryxdesign/core/Banner'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { StatusTiles } from '../../components/StatusTiles'

const GB = 1_000_000_000
const FREE_BYTES = 10 * GB
const WARN_BYTES = 8 * GB
const RECENT = 5

function QueueCard({ title, count, unit = '건', href, hint }: { title: string; count: number; unit?: string; href: string; hint: string }) {
  return (
    <ClickableCard label={`${title} ${count}${unit}`} href={href} padding={5} variant={count > 0 ? 'yellow' : 'default'}>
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <VStack gap={3}>
      <Heading level={2}>{title}</Heading>
      {children}
    </VStack>
  )
}

export function AdminHomePage() {
  const query = useQuery('admin-home', async (api) => {
    const [summary, logs] = await Promise.all([api.adminSummary(), api.adminLogs()])
    return { summary, logs: logs.slice(0, RECENT) }
  })
  return (
    <Page title="관리자 홈" width="full">
      <QueryView query={query}>
        {({ summary, logs }) => {
          const most = Math.max(1, ...summary.openByTrade.map((row) => row.count))
          return (
            <VStack gap={8}>
              <Grid columns={{ minWidth: 240, max: 3 }} gap={4}>
                <QueueCard title="회원 승인 대기" count={summary.waitingMembers} href={paths.adminMembers} hint="이름과 동·호수를 확인해 주세요" />
                <QueueCard title="공용부 글 승인 대기" count={summary.waitingCommon} href={paths.adminCommon} hint="승인하기 전에는 글쓴이만 봅니다" />
                <QueueCard title="도면 방향 미확인" count={summary.uncheckedUnits} unit="세대" href={`${paths.adminUnits}?only=unchecked`} hint="좌우 반전이 추정으로만 정해져 있습니다" />
              </Grid>
              <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
                <Section title="세대 하자">
                  <StatusTiles counts={summary.unit} hrefOf={(status) => `${paths.adminDefects}?status=${status}`} />
                </Section>
                <Section title="아파트 시설 하자">
                  <StatusTiles counts={summary.common} hrefOf={(status) => `${paths.adminCommon}?status=${status}`} />
                </Section>
                <Section title="공종별 남은 하자">
                  {summary.openByTrade.length === 0 && <EmptyState isCompact title="남은 하자가 없습니다" />}
                  {summary.openByTrade.map(({ trade, count }) => (
                    <ProgressBar key={trade} label={trade || '공종 모름'} value={count} max={most} hasValueLabel formatValueLabel={(value) => `${value}건`} />
                  ))}
                </Section>
                <VStack gap={8}>
                  <Section title="최근 변경">
                    <List hasDividers density="compact">
                      {logs.map((log) => (
                        <ListItem key={log.id} label={`${log.action} · ${log.target}`} description={`${log.at} ${log.actor}`} />
                      ))}
                    </List>
                    <Text>
                      <Link href={paths.adminLogs}>변경 기록 모두 보기</Link>
                    </Text>
                  </Section>
                  <Section title="사진 저장 공간">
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
                  </Section>
                </VStack>
              </Grid>
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
