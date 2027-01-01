import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Icon } from '@astryxdesign/core/Icon'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectDetail } from '../../components/DefectDetail'
import { DefectList } from '../../components/DefectList'
import { Page, QueryView } from '../../components/Page'
import { PhotoInput } from '../../components/PhotoInput'
import { useAction } from '../../components/useAction'
import { defectTitle } from '../../domain/format'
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
              <Button label="완료 처리" variant="permission-primary" onClick={() => onDone(photo?.id)} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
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
    <VStack gap={3}>
      <Heading level={2}>다른 {planType} 세대는 어떤가요?</Heading>
      {matches.length > 0 ? (
        <DefectList defects={matches} hrefOf={(d) => paths.commonDefect(d.id)} emptyTitle="" />
      ) : (
        <Text color="secondary">
          {defect.space} {defect.part}에 대한 이웃 글이 아직 없습니다.
        </Text>
      )}
      <HStack>
        <Button label={`${planType} 이웃에게 물어보기`} size="lg" href={`${paths.commonTypeNew}?from=${defect.id}`} />
      </HStack>
    </VStack>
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

  return (
    <Page
      title={defect ? `${defect.no}. ${defectTitle(defect)}` : '하자 상세'}
      back={backTarget}
      actions={
        defect?.canEdit && (
          <>
            {defect.canDelete && <Button className="flush-start" label="삭제" variant="ghost" onClick={() => setIsDeleting(true)} />}
            <Button label="수정" variant="permission" href={scope === 'unit' ? paths.defectEdit(id) : paths.commonEdit(id)} />
          </>
        )
      }
    >
      <QueryView query={query}>{(data) => <DefectDetail defect={data} />}</QueryView>
      {defect?.scope === 'unit' && defect.canSetStatus && (
        <HStack gap={2} wrap="wrap">
          {defect.status === 'open' && (
            <Button label="처리 중으로 바꾸기" size="lg" variant="permission" onClick={() => change('doing', "'처리 중'으로 바꿨습니다.")} />
          )}
          {defect.status !== 'done' ? (
            <Button label="완료 처리" size="lg" variant="permission-primary" onClick={() => setIsClosing(true)} />
          ) : (
            <Button label="다시 하자가 생겼어요" size="lg" variant="permission" onClick={() => change('open', "'미처리'로 되돌렸습니다.")} />
          )}
        </HStack>
      )}
      {defect?.scope === 'unit' && currentIndex >= 0 && siblings.length > 1 && (
        <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
          <Button
            label={prevDefect ? `이전 (${prevDefect.no}번)` : '이전 하자'}
            variant="secondary"
            size="sm"
            icon={<Icon icon="chevronLeft" size="sm" />}
            href={prevDefect ? `${paths.defect(prevDefect.id)}${search}` : undefined}
            isDisabled={!prevDefect}
          />
          <Text type="supporting" hasTabularNumbers>
            {currentIndex + 1} / {siblings.length}
          </Text>
          <Button
            label={nextDefect ? `다음 (${nextDefect.no}번)` : '다음 하자'}
            variant="secondary"
            size="sm"
            endContent={<Icon icon="chevronRight" size="sm" />}
            href={nextDefect ? `${paths.defect(nextDefect.id)}${search}` : undefined}
            isDisabled={!nextDefect}
          />
        </HStack>
      )}
      {defect?.scope === 'unit' && <SameTypeSection defect={defect} />}
      {defect?.canMarkSame && (
        <VStack gap={2}>
          <HStack>
            <Button
              label={defect.isMarkedSame ? '우리 집도 있어요 취소' : '우리 집도 있어요'}
              size="lg"
              variant={defect.isMarkedSame ? 'permission' : 'permission-primary'}
              clickAction={async () => {
                const message = defect.isMarkedSame ? '표시를 취소했습니다.' : '우리 집도 있다고 표시했습니다.'
                if (await act(() => api.markSame(id, !defect.isMarkedSame), message)) query.reload()
              }}
            />
          </HStack>
          <Text type="supporting">한 집에서 여러 명이 눌러도 한 세대로 셉니다. 이웃에게는 세대 수만 보이고 동·호수는 보이지 않습니다.</Text>
        </VStack>
      )}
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
