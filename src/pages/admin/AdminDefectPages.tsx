import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { useState } from 'react'
import { useOutletContext, useParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectDetail } from '../../components/DefectDetail'
import { DetailCard } from '../../components/DetailCard'
import { FilterBar } from '../../components/FilterBar'
import { Page, QueryView } from '../../components/Page'
import { PagedList } from '../../components/PagedList'
import { ReasonDialog } from '../../components/ReasonDialog'
import { SearchInput } from '../../components/SearchInput'
import { StatusFilter, type StatusFilterValue } from '../../components/StatusFilter'
import { useAction } from '../../components/useAction'
import { defectTitle, isStatus, unitName } from '../../domain/format'
import { TRADES, type Scope, type Status } from '../../domain/types'
import { NotFoundPage } from '../NotFoundPage'
import { DefectTable } from './DefectTable'
import { DongSelector } from './DongSelector'
import { useFilters } from './useFilters'

const TRADE_NAMES = [...new Set(Object.values(TRADES).flat())].sort()
/** 주소에서 '공종을 모르는 것만'을 뜻하는 값 */
const UNKNOWN = 'unknown'

const statusOf = (value: string) => (isStatus(value) ? value : undefined)
const clearAll = (value: StatusFilterValue) => (value === 'all' ? null : value)

export function AdminDefectsPage() {
  const { get, page, set } = useFilters()
  const [status, dong, trade, words] = [statusOf(get('status')), get('dong'), get('trade'), get('q')]
  const dongs = useQuery('admin-dongs', (api) => api.adminDongs())
  const query = useQuery(
    `admin-defects-${JSON.stringify([status, dong, trade, words, page])}`,
    (api) => api.adminDefectPage({ status, dong: Number(dong) || undefined, trade: trade === UNKNOWN ? '' : trade || undefined, words }, page),
    { keepsPrevious: true },
  )
  return (
    <Page title="세대 하자" description="볼 수만 있고 내용은 고칠 수 없습니다." width="full">
      <DetailCard>
        <FilterBar>
          <StatusFilter value={status ?? 'all'} onChange={(next) => set({ status: clearAll(next) })} />
          <DongSelector dongs={dongs.data ?? []} value={dong} onChange={(value) => set({ dong: value })} />
          <Selector
            label="공종"
            isLabelHidden
            hasClear
            placeholder="모든 공종"
            width={140}
            options={[...TRADE_NAMES, { value: UNKNOWN, label: '모름' }]}
            value={trade || null}
            onChange={(value) => set({ trade: value })}
          />
          <SearchInput placeholder="동·호수, 위치, 내용" width={240} value={words} onChange={(value) => set({ q: value })} />
        </FilterBar>
        <PagedList query={query} onPage={(next) => set({ page: next })}>
          {(defects) => <DefectTable scope="unit" defects={defects} hrefOf={paths.adminDefect} />}
        </PagedList>
      </DetailCard>
    </Page>
  )
}

export function AdminCommonPage() {
  const { get, page, set } = useFilters()
  const [status, words] = [statusOf(get('status')), get('q')]
  const scope = (['common', 'type'] as const).find((value) => value === get('kind'))
  // 홈에서 처리 상태를 눌러 들어오면 전체 목록부터 보여준다.
  const tab = get('tab') || (status ? 'all' : 'pending')
  const query = useQuery(
    `admin-common-${JSON.stringify(tab === 'pending' ? [tab, page] : [tab, status, scope, words, page])}`,
    async (api) => ({ tab, ...(await api.adminCommonPage(tab === 'pending' ? { isWaiting: true } : { status, scope, words }, page)) }),
    { keepsPrevious: true },
  )
  return (
    <Page title="공용부 하자" description="아파트 시설 글과 같은 타입끼리 나누는 글을 함께 승인합니다." width="full">
      <DetailCard>
        <TabList value={tab} onChange={(next) => set({ tab: next })} edge="outsetStart" hasDivider>
          <Tab value="pending" label={`승인 대기 ${query.data?.waiting ?? ''}`} />
          <Tab value="all" label={`전체 ${query.data?.all ?? ''}`} />
        </TabList>
        {tab === 'all' && (
          <FilterBar>
            <StatusFilter value={status ?? 'all'} onChange={(next) => set({ tab: 'all', status: clearAll(next) })} />
            <Selector
              label="구분"
              isLabelHidden
              hasClear
              placeholder="시설과 타입"
              width={150}
              options={[
                { value: 'common', label: '아파트 시설' },
                { value: 'type', label: '평면 타입' },
              ]}
              value={scope ?? null}
              onChange={(value) => set({ tab: 'all', kind: value })}
            />
            <SearchInput placeholder="위치, 내용" width={240} value={words} onChange={(value) => set({ tab: 'all', q: value })} />
          </FilterBar>
        )}
        <PagedList query={query.data?.tab === tab ? query : { ...query, data: undefined }} onPage={(next) => set({ page: next })}>
          {(defects) => <DefectTable scope="common" defects={defects} hrefOf={paths.adminCommonDefect} />}
        </PagedList>
      </DetailCard>
    </Page>
  )
}

function AdminDetailPage({ scope }: { scope: Scope }) {
  const { id = '' } = useParams()
  const api = useApi()
  const act = useAction()
  const recount = useOutletContext<() => void>()
  const query = useQuery(`admin-defect-${id}`, (a) => a.getDefect(id))
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null)
  const defect = query.data
  // 하나를 처리하면 목록으로 돌아가지 않고 다음 글을 바로 검토할 수 있게 한다.
  const waiting = useQuery(`admin-next-${id}-${defect?.review}`, async (a) => (scope === 'common' ? (await a.adminCommonPage({ isWaiting: true }, 1)).rows.filter((d) => d.id !== id) : []))
  const next = defect?.review === 'pending' ? undefined : waiting.data?.[0]

  if (query.error?.code === 'not_found' || (defect && (defect.scope === 'unit') !== (scope === 'unit'))) return <NotFoundPage />

  const run = async (action: () => Promise<unknown>, message: string) => {
    setDialog(null)
    await act(action, message)
    query.reload()
    recount()
  }
  const setStatus = (status: Status) => run(() => api.setDefectStatus(id, status), '처리 상태를 바꿨습니다.')

  return (
    <Page
      width="full"
      title={defect ? `${defect.unit ? `${unitName(defect.unit)} ` : ''}${defect.no}. ${defectTitle(defect)}` : '하자 상세'}
      description={scope === 'unit' ? '읽기 전용입니다. 내용과 처리 상태는 그 집 입주민만 바꿉니다.' : undefined}
      back={scope === 'unit' ? { label: '세대 하자', href: paths.adminDefects } : { label: '공용부 하자', href: paths.adminCommon }}
      actions={
        defect?.review === 'pending' ? (
          <>
            <Button label="반려" variant="permission" onClick={() => setDialog('reject')} />
            <Button label="승인하고 공개" variant="permission-primary" onClick={() => setDialog('approve')} />
          </>
        ) : (
          defect?.review && (
            <>
              {defect.review === 'approved' && <Button label="공개 취소" variant="permission" onClick={() => setDialog('reject')} />}
              {defect.canSetStatus && (
                <>
                  {defect.status === 'open' && <Button label="처리 중으로" variant="permission" onClick={() => setStatus('doing')} />}
                  {defect.status !== 'done' ? (
                    <Button label="완료 처리" variant="permission-primary" onClick={() => setStatus('done')} />
                  ) : (
                    <Button label="미처리로 되돌리기" variant="permission" onClick={() => setStatus('open')} />
                  )}
                </>
              )}
              {next && <Button label="다음 승인 대기 글" href={paths.adminCommonDefect(next.id)} />}
            </>
          )
        )
      }
    >
      <QueryView query={query}>{(data) => <DefectDetail defect={data} showUnit />}</QueryView>
      {dialog === 'approve' && defect && (
        <AlertDialog
          isOpen
          onOpenChange={() => setDialog(null)}
          title={defect.planType ? `${defect.planType} 입주민에게 공개할까요?` : '모든 입주민에게 공개할까요?'}
          description={`${defect.planType ? '집 안 사진입니다. 얼굴, 가족사진, 우편물, 동·호수가' : '사진에 얼굴이나 차량 번호가'} 보이지 않는지 확인해 주세요. 작성자는 '입주민'으로만 표시됩니다.`}
          cancelLabel="취소"
          actionLabel="승인하고 공개"
          actionVariant="permission-primary"
          onAction={() => run(() => api.adminReviewCommon(id, defect.version, true, ''), '승인했습니다.')}
        />
      )}
      {dialog === 'reject' && defect && (
        <ReasonDialog
          title={defect.review === 'approved' ? '공개 취소' : '공용부 글 반려'}
          description={`${defect.review === 'approved' ? '다른 입주민에게 바로 보이지 않게 됩니다. ' : ''}사유는 글쓴이에게 그대로 보입니다.`}
          actionLabel={defect.review === 'approved' ? '공개 취소' : '반려'}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => run(() => api.adminReviewCommon(id, defect.version, false, reason), defect.review === 'approved' ? '공개를 취소했습니다.' : '반려했습니다.')}
        />
      )}
    </Page>
  )
}

export const AdminDefectPage = () => <AdminDetailPage scope="unit" />
export const AdminCommonDefectPage = () => <AdminDetailPage scope="common" />
