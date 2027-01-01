import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Icon } from '@astryxdesign/core/Icon'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { MoreMenu } from '@astryxdesign/core/MoreMenu'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectDetail } from '../../components/DefectDetail'
import { DefectList } from '../../components/DefectList'
import { DetailCard, StatusChip } from '../../components/DetailCard'
import { HouseholdCount } from '../../components/labels'
import { Page, PageHeading, QueryView } from '../../components/Page'
import { PhotoInput } from '../../components/PhotoInput'
import { useAction } from '../../components/useAction'
import { defectTitle, statusLabel } from '../../domain/format'
import type { DefectView, PhotoRef, Scope, Status } from '../../domain/types'
import { MAX_PHOTOS } from '../../domain/validate'
import { NotFoundPage } from '../NotFoundPage'
import { filterAndSortDefects, readResidentFilters } from './defectFilters'

function DoneDialog({ canAddPhoto, onDone, onClose }: { canAddPhoto: boolean; onDone: (photoId?: string) => void; onClose: () => void }) {
  const [photo, setPhoto] = useState<PhotoRef>()
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={440}>
      <Layout
        header={<DialogHeader title="수리가 끝났나요?" subtitle="완료일은 오늘로 기록됩니다." onOpenChange={onClose} />}
        content={
          <LayoutContent>
            {canAddPhoto && (
              <PhotoInput kind="done" label="완료 사진 (선택)" description="수리한 곳을 찍어 두면 리포트에 함께 나옵니다." value={photo} onChange={setPhoto} />
            )}
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label="완료 처리" variant="primary" onClick={() => onDone(photo?.id)} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

const STEPS: Status[] = ['open', 'doing', 'done']

/** 지금 단계만 상태색으로 표시한다. 셋 다 칠하면 어디까지 왔는지 알 수 없다. */
function StatusSteps({ status }: { status: Status }) {
  return (
    <HStack as="ol" className="detail-steps" gap={2} vAlign="center" aria-label="처리 단계">
      {STEPS.map((step, index) => (
        <HStack as="li" key={step} gap={2} vAlign="center" aria-current={step === status ? 'step' : undefined}>
          {index > 0 && <Icon icon="chevronRight" size="sm" color="secondary" />}
          {step === status ? (
            <StatusChip status={step} />
          ) : (
            <Text type="supporting" textWrap="nowrap">
              {statusLabel[step]}
            </Text>
          )}
        </HStack>
      ))}
    </HStack>
  )
}

const backOf: Record<Scope, { label: string; href: string }> = {
  unit: { label: '우리 집 하자', href: paths.defects },
  common: { label: '공용부 하자', href: paths.common },
  type: { label: '우리 타입 하자', href: paths.commonType },
}

/** 우리 집 하자와 공간, 부위가 같은 이웃 글을 찾아 준다. */
function SameTypeSection({ defect }: { defect: DefectView }) {
  const query = useQuery(`same-type-${defect.id}`, (api) => api.listType())
  const matches = query.data?.filter((d) => d.space === defect.space && d.part === defect.part) ?? []
  const planType = defect.unit?.planType
  if (!planType || !query.data) return null
  return (
    <DetailCard title={`다른 ${planType} 세대는 어떤가요?`}>
      {matches.length > 0 ? (
        <DefectList defects={matches} hrefOf={(d) => paths.commonDefect(d.id)} emptyTitle="" />
      ) : (
        <Text color="secondary">
          {defect.space} {defect.part}에 대한 이웃 글이 아직 없습니다.
        </Text>
      )}
      <HStack>
        <Button label={`${planType} 이웃에게 물어보기`} href={`${paths.commonTypeNew}?from=${defect.id}`} />
      </HStack>
    </DetailCard>
  )
}

function DetailPage({ scope }: { scope: Scope }) {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const api = useApi()
  const act = useAction()
  const query = useQuery(`defect-${id}`, (a) => a.getDefect(id))
  const listQuery = useQuery('unit-defects-nav', (a) => a.listDefects(), { enabled: scope === 'unit' })
  const navigate = useNavigate()
  const [isDeleting, setIsDeleting] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const defect = query.data

  if (query.error?.code === 'not_found' || (defect && (defect.scope === 'unit') !== (scope === 'unit'))) return <NotFoundPage />

  const search = scope === 'unit' && params.toString() ? `?${params.toString()}` : ''
  const siblings = scope === 'unit' && listQuery.data ? filterAndSortDefects(listQuery.data, readResidentFilters(params, 'newest')) : []
  const currentIndex = siblings.findIndex((item) => item.id === id)
  const prevDefect = currentIndex > 0 ? siblings[currentIndex - 1] : null
  const nextDefect = currentIndex >= 0 && currentIndex < siblings.length - 1 ? siblings[currentIndex + 1] : null
  const backTarget =
    (defect?.scope ?? scope) === 'unit' ? { label: backOf.unit.label, href: `${paths.defects}${search}` } : backOf[defect?.scope ?? scope]

  const change = async (status: Status, message: string, donePhotoId?: string) => {
    if (await act(() => api.setDefectStatus(id, status, donePhotoId), message)) {
      query.reload()
      if (scope === 'unit') listQuery.reload()
    }
    setIsClosing(false)
  }

  const header = defect && (
    <VStack gap={2}>
      <HStack gap={2} vAlign="center" hAlign="between">
        <HStack gap={2} vAlign="center" wrap="wrap">
          <HStack className="detail-chip" paddingInline={2} vAlign="center">
            <Text type="supporting" color="primary" textWrap="nowrap" hasTabularNumbers>
              하자 {defect.no}번
            </Text>
          </HStack>
          {defect.scope === 'type' ? <HouseholdCount count={defect.households} /> : <StatusChip status={defect.status} />}
        </HStack>
        {defect.canEdit && (
          <HStack className="detail-tools" gap={0} vAlign="center">
            <Button label="수정" variant="ghost" icon={<Icon icon={Pencil} size="sm" />} href={scope === 'unit' ? paths.defectEdit(id) : paths.commonEdit(id)} />
            {defect.canDelete && (
              <MoreMenu label="더보기" alignment="end" items={[{ label: '삭제', variant: 'destructive', onClick: () => setIsDeleting(true) }]} />
            )}
          </HStack>
        )}
      </HStack>
      <PageHeading>{defectTitle(defect)}</PageHeading>
    </VStack>
  )

  const statusCard = defect?.scope === 'unit' && defect.canSetStatus && (
    <DetailCard title="하자 처리">
      <StatusSteps status={defect.status} />
      {defect.status === 'done' ? (
        <Button label="다시 하자가 생겼어요" size="lg" variant="soft" onClick={() => change('open', "'미처리'로 되돌렸습니다.")} />
      ) : (
        <HStack className="detail-actions" gap={2} wrap="wrap">
          {defect.status === 'open' && (
            <Button label="처리 중으로 바꾸기" size="lg" variant="soft" onClick={() => change('doing', "'처리 중'으로 바꿨습니다.")} />
          )}
          <Button label="완료 처리" size="lg" variant="primary" onClick={() => setIsClosing(true)} />
        </HStack>
      )}
    </DetailCard>
  )

  const sameCard = defect?.canMarkSame && (
    <DetailCard title="우리 집도 같은가요?">
      <Button
        label={defect.isMarkedSame ? '우리 집도 있어요 취소' : '우리 집도 있어요'}
        size="lg"
        variant={defect.isMarkedSame ? 'soft' : 'primary'}
        clickAction={async () => {
          const message = defect.isMarkedSame ? '표시를 취소했습니다.' : '우리 집도 있다고 표시했습니다.'
          if (await act(() => api.markSame(id, !defect.isMarkedSame), message)) query.reload()
        }}
      />
      <Text type="supporting">한 집에서 여러 명이 눌러도 한 세대로 셉니다. 이웃에게는 세대 수만 보이고 동·호수는 보이지 않습니다.</Text>
    </DetailCard>
  )

  return (
    <Page title={defect ? `${defect.no}. ${defectTitle(defect)}` : '하자 상세'} back={backTarget} isTitleInBody={!query.error}>
      <QueryView query={query}>{(data) => <DefectDetail defect={data} header={header} actions={statusCard || sameCard} />}</QueryView>
      {defect?.scope === 'unit' && currentIndex >= 0 && siblings.length > 1 && (
        <HStack className="page-actions" role="navigation" aria-label="이전·다음 하자" gap={2} vAlign="center" hAlign="between">
          <Button
            label={prevDefect ? `이전 ${prevDefect.no}번` : '이전 하자'}
            variant="secondary"
            icon={<Icon icon="chevronLeft" size="sm" />}
            href={prevDefect ? `${paths.defect(prevDefect.id)}${search}` : undefined}
            isDisabled={!prevDefect}
          />
          <Text type="supporting" hasTabularNumbers>
            {currentIndex + 1} / {siblings.length}
          </Text>
          <Button
            label={nextDefect ? `다음 ${nextDefect.no}번` : '다음 하자'}
            variant="secondary"
            endContent={<Icon icon="chevronRight" size="sm" />}
            href={nextDefect ? `${paths.defect(nextDefect.id)}${search}` : undefined}
            isDisabled={!nextDefect}
          />
        </HStack>
      )}
      {defect?.scope === 'unit' && <SameTypeSection defect={defect} />}
      {isDeleting && defect && (
        <AlertDialog
          isOpen
          onOpenChange={() => setIsDeleting(false)}
          title="이 글을 지울까요?"
          description={`${scope === 'unit' ? '가족에게도 보이지 않고 리포트에서도 빠집니다. ' : ''}글은 보관되며 '지운 글'에서 언제든 되살릴 수 있습니다.`}
          cancelLabel="취소"
          actionLabel="삭제"
          onAction={async () => {
            setIsDeleting(false)
            if (await act(() => api.deleteDefect(id), '글을 지웠습니다.')) navigate(scope === 'unit' ? paths.defects : paths.commonMine, { replace: true })
          }}
        />
      )}
      {isClosing && defect && (
        <DoneDialog
          canAddPhoto={defect.photos.length < MAX_PHOTOS}
          onDone={(photoId) => change('done', '완료 처리했습니다.', photoId)}
          onClose={() => setIsClosing(false)}
        />
      )}
    </Page>
  )
}

export const UnitDefectPage = () => <DetailPage scope="unit" />
export const CommonDefectPage = () => <DetailPage scope="common" />
