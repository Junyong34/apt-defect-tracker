import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectDetail } from '../../components/DefectDetail'
import { Page, QueryView } from '../../components/Page'
import { ReasonDialog } from '../../components/ReasonDialog'
import { StatusFilter } from '../../components/StatusFilter'
import { useAction } from '../../components/useAction'
import { defectTitle, isStatus, unitName } from '../../domain/format'
import type { Scope, Status } from '../../domain/types'
import { NotFoundPage } from '../NotFoundPage'
import { DefectTable } from './DefectTable'

export function AdminDefectsPage() {
  const query = useQuery('admin-defects', (api) => api.adminDefects())
  const [params, setParams] = useSearchParams()
  const [dong, setDong] = useState<string | null>(null)
  const wanted = params.get('status')
  const status = isStatus(wanted) ? wanted : 'all'
  return (
    <Page title="세대 하자" description="볼 수만 있고 내용은 고칠 수 없습니다." width="full">
      <QueryView query={query}>
        {(defects) => (
          <VStack gap={4}>
            <HStack gap={3} wrap="wrap">
              <StatusFilter value={status} onChange={(next) => setParams(next === 'all' ? {} : { status: next }, { replace: true })} />
              <Selector
                label="동"
                isLabelHidden
                hasClear
                placeholder="모든 동"
                width={140}
                options={[...new Set(defects.map((d) => String(d.unit?.dong)))].sort().map((value) => ({ value, label: `${value}동` }))}
                value={dong}
                onChange={setDong}
              />
            </HStack>
            <DefectTable
              scope="unit"
              defects={defects.filter((d) => (status === 'all' || d.status === status) && (!dong || String(d.unit?.dong) === dong))}
              hrefOf={paths.adminDefect}
            />
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}

export function AdminCommonPage() {
  const query = useQuery('admin-common', (api) => api.adminCommon())
  const [tab, setTab] = useState('pending')
  return (
    <Page title="공용부 하자" description="아파트 시설 글과 같은 타입끼리 나누는 글을 함께 승인합니다." width="full">
      <QueryView query={query}>
        {(defects) => {
          const waiting = defects.filter((d) => d.review === 'pending')
          return (
            <VStack gap={4}>
              <TabList value={tab} onChange={setTab} hasDivider>
                <Tab value="pending" label={`승인 대기 ${waiting.length}`} />
                <Tab value="all" label={`전체 ${defects.length}`} />
              </TabList>
              <DefectTable scope="common" defects={tab === 'pending' ? waiting : defects} hrefOf={paths.adminCommonDefect} />
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}

function AdminDetailPage({ scope }: { scope: Scope }) {
  const { id = '' } = useParams()
  const api = useApi()
  const act = useAction()
  const query = useQuery(`admin-defect-${id}`, (a) => a.getDefect(id))
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null)
  const defect = query.data

  if (query.error?.code === 'not_found' || (defect && (defect.scope === 'unit') !== (scope === 'unit'))) return <NotFoundPage />

  const run = async (action: () => Promise<unknown>, message: string) => {
    setDialog(null)
    await act(action, message)
    query.reload()
  }
  const setStatus = (status: Status) => run(() => api.setDefectStatus(id, status), '처리 상태를 바꿨습니다.')

  return (
    <Page
      title={defect ? `${defect.unit ? `${unitName(defect.unit)} ` : ''}${defect.no}. ${defectTitle(defect)}` : '하자 상세'}
      description={scope === 'unit' ? '읽기 전용입니다. 내용과 처리 상태는 그 집 입주민만 바꿉니다.' : undefined}
      back={scope === 'unit' ? { label: '세대 하자', href: paths.adminDefects } : { label: '공용부 하자', href: paths.adminCommon }}
      actions={
        defect?.review === 'pending' ? (
          <>
            <Button label="반려" onClick={() => setDialog('reject')} />
            <Button label="승인하고 공개" variant="primary" onClick={() => setDialog('approve')} />
          </>
        ) : (
          defect?.scope === 'common' &&
          defect.canSetStatus && (
            <>
              {defect.status === 'open' && <Button label="처리 중으로" onClick={() => setStatus('doing')} />}
              {defect.status !== 'done' ? (
                <Button label="완료 처리" variant="primary" onClick={() => setStatus('done')} />
              ) : (
                <Button label="미처리로 되돌리기" onClick={() => setStatus('open')} />
              )}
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
          actionVariant="primary"
          onAction={() => run(() => api.adminReviewCommon(id, defect.version, true, ''), '승인했습니다.')}
        />
      )}
      {dialog === 'reject' && defect && (
        <ReasonDialog
          title="공용부 글 반려"
          description="글쓴이에게 그대로 보입니다."
          actionLabel="반려"
          onClose={() => setDialog(null)}
          onSubmit={(reason) => run(() => api.adminReviewCommon(id, defect.version, false, reason), '반려했습니다.')}
        />
      )}
    </Page>
  )
}

export const AdminDefectPage = () => <AdminDetailPage scope="unit" />
export const AdminCommonDefectPage = () => <AdminDetailPage scope="common" />
