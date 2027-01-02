import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { List, ListItem } from '@astryxdesign/core/List'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { useState } from 'react'
import { useQuery } from '../../api/context'
import type { Stats } from '../../api/types'
import { paths } from '../../app/paths'
import { useCanOpen } from '../../auth/useCanOpen'
import { DetailCard } from '../../components/DetailCard'
import { MoveIcon, MoveLink } from '../../components/MoveLink'
import { Page, QueryView } from '../../components/Page'
import { StatusTiles } from '../../components/StatusTiles'
import type { LogEntry } from '../../domain/types'

const GB = 1_000_000_000
const FREE_BYTES = 10 * GB
const WARN_BYTES = 8 * GB
const RECENT = 3
const TOP_TRADES = 5
const TOP_TRADES_NARROW = 3

/** 처리할 일 한 줄. 없으면 설명을 줄여 눈에 덜 띄게 한다. */
function QueueRow({ title, count, unit = '건', href, hint }: { title: string; count: number; unit?: string; href: string; hint: string }) {
  return (
    <ListItem
      href={href}
      label={
        <Text color={count > 0 ? 'primary' : 'secondary'}>
          {`${title} `}
          <VisuallyHidden>{`${count}${unit}`}</VisuallyHidden>
        </Text>
      }
      description={count > 0 && <Text type="supporting">{hint}</Text>}
      endContent={
        <HStack gap={2} vAlign="center" aria-hidden>
          {count > 0 ? <Badge variant="warning" label={`${count}${unit}`} /> : <Text color="secondary">없음</Text>}
          <MoveIcon />
        </HStack>
      }
    />
  )
}

function TradeCard({ rows }: { rows: Stats['openByTrade'] }) {
  const [showsAll, setShowsAll] = useState(false)
  const most = Math.max(1, ...rows.map((row) => row.count))
  const top = useMediaQuery('(max-width: 768px)') ? TOP_TRADES_NARROW : TOP_TRADES
  const rest = rows.length - top
  return (
    <DetailCard title="공종별 남은 하자">
      {rows.length === 0 && <EmptyState isCompact title="남은 하자가 없습니다" />}
      {rows.slice(0, showsAll ? undefined : top).map(({ trade, count }) => (
        <ProgressBar
          key={trade}
          label={trade || '공종 모름'}
          value={count}
          max={most}
          variant={count === most ? 'accent' : 'neutral'}
          hasValueLabel
          formatValueLabel={(value) => `${value}건`}
        />
      ))}
      {rest > 0 && (
        <HStack>
          <Button className="flush-start" variant="ghost" size="sm" label={showsAll ? '접기' : `나머지 ${rest}개 공종 보기`} aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)} />
        </HStack>
      )}
    </DetailCard>
  )
}

const LogsCard = ({ logs }: { logs: LogEntry[] }) => (
  <DetailCard title="최근 변경" action={logs.length > 0 && <MoveLink href={paths.adminLogs} label="변경 기록 전체 보기">전체 보기</MoveLink>}>
    {logs.length === 0 ? (
      <EmptyState isCompact title="아직 변경 기록이 없습니다" />
    ) : (
      <List hasDividers density="compact" edge="flush">
        {logs.map((log) => (
          <ListItem key={log.id} label={`${log.action} · ${log.target}`} description={`${log.at} ${log.actor}`} />
        ))}
      </List>
    )}
  </DetailCard>
)

const StorageCard = ({ bytes }: { bytes: number }) => (
  <DetailCard title="사진 저장 공간">
    <ProgressBar
      label="무료 10 GB 중 사용량"
      value={bytes}
      max={FREE_BYTES}
      hasValueLabel
      formatValueLabel={(value) => `${(value / GB).toFixed(2)} GB`}
      marks={[{ value: WARN_BYTES, label: '경고 기준 8 GB' }]}
    />
    {bytes >= WARN_BYTES && <Banner status="warning" title="무료 한도에 가까워졌습니다" description="10 GB를 넘으면 멈추지 않고 요금이 나옵니다." />}
  </DetailCard>
)

export function AdminHomePage() {
  const isSuper = useCanOpen('superAdmin')
  const query = useQuery(`admin-home-${isSuper}`, async (api) => {
    const [summary, detail] = await Promise.all([api.adminSummary(), isSuper ? Promise.all([api.adminStats(), api.adminLogPage({}, 1)]) : null])
    return { summary, detail: detail && { stats: detail[0], logs: detail[1].rows.slice(0, RECENT) } }
  })
  return (
    <Page title="관리자 홈" width="full">
      <QueryView query={query}>
        {({ summary, detail }) => (
          <VStack gap={4}>
            <DetailCard title="확인할 일">
              <List hasDividers edge="flush" className="row-list">
                <QueueRow title="가입·호수 변경 승인 대기" count={summary.waitingMembers} href={paths.adminMembers} hint="이름과 동·호수를 확인해 주세요." />
                <QueueRow title="시설·타입 글 승인 대기" count={summary.waitingCommon} href={paths.adminCommon} hint="승인 전에는 글쓴이와 관리자만 볼 수 있습니다." />
                <QueueRow title="도면 방향 미확인" count={summary.uncheckedUnits} unit="세대" href={`${paths.adminUnits}?only=unchecked`} hint="좌우 반전이 추정으로만 정해져 있습니다." />
              </List>
            </DetailCard>
            <Grid columns={{ minWidth: 300, max: 2 }} gap={4} className="home-pair-grid">
              {detail && (
                <DetailCard title="세대 하자" action={<MoveLink href={paths.adminStats}>세대별 통계</MoveLink>}>
                  <StatusTiles isInset scopeLabel="세대 하자" counts={detail.stats.unit} hrefOf={(status) => `${paths.adminDefects}?status=${status}`} />
                </DetailCard>
              )}
              <DetailCard title="아파트 시설 하자" action={<MoveLink href={`${paths.adminCommon}?tab=all&kind=common`} label="아파트 시설 하자 전체 보기">전체 보기</MoveLink>}>
                <StatusTiles isInset scopeLabel="아파트 시설 하자" counts={summary.common} hrefOf={(status) => `${paths.adminCommon}?status=${status}`} />
              </DetailCard>
              {detail && (
                <>
                  <TradeCard rows={detail.stats.openByTrade} />
                  <VStack gap={4}>
                    <LogsCard logs={detail.logs} />
                    <StorageCard bytes={detail.stats.photoBytes} />
                  </VStack>
                </>
              )}
            </Grid>
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
