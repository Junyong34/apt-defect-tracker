import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { HStack } from '@astryxdesign/core/Stack'
import { useState } from 'react'
import { useParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectDetail } from '../../components/DefectDetail'
import { Page, QueryView } from '../../components/Page'
import { PhotoInput } from '../../components/PhotoInput'
import { useAction } from '../../components/useAction'
import { defectTitle } from '../../domain/format'
import type { PhotoRef, Scope, Status } from '../../domain/types'
import { MAX_PHOTOS } from '../../domain/validate'
import { NotFoundPage } from '../NotFoundPage'

function DoneDialog({ canAddPhoto, onDone, onClose }: { canAddPhoto: boolean; onDone: (photoId?: string) => void; onClose: () => void }) {
  const [photo, setPhoto] = useState<PhotoRef>()
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={440}>
      <Layout
        height="auto"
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

function DetailPage({ scope }: { scope: Scope }) {
  const { id = '' } = useParams()
  const api = useApi()
  const act = useAction()
  const query = useQuery(`defect-${id}`, (a) => a.getDefect(id))
  const [isClosing, setIsClosing] = useState(false)
  const defect = query.data

  if (query.error?.code === 'not_found' || (defect && defect.scope !== scope)) return <NotFoundPage />

  const change = async (status: Status, message: string, donePhotoId?: string) => {
    if (await act(() => api.setDefectStatus(id, status, donePhotoId), message)) query.reload()
    setIsClosing(false)
  }

  return (
    <Page
      title={defect ? `${defect.no}. ${defectTitle(defect)}` : '하자 상세'}
      back={scope === 'unit' ? { label: '우리 집 하자', href: paths.defects } : { label: '공용부 하자', href: paths.common }}
      actions={
        defect?.canEdit && (
          <Button label="수정" href={scope === 'unit' ? paths.defectEdit(id) : paths.commonEdit(id)} />
        )
      }
    >
      <QueryView query={query}>{(data) => <DefectDetail defect={data} />}</QueryView>
      {defect?.scope === 'unit' && defect.canSetStatus && (
        <HStack gap={2} wrap="wrap">
          {defect.status === 'open' && (
            <Button label="처리 중으로 바꾸기" size="lg" onClick={() => change('doing', "'처리 중'으로 바꿨습니다.")} />
          )}
          {defect.status !== 'done' ? (
            <Button label="완료 처리" size="lg" variant="primary" onClick={() => setIsClosing(true)} />
          ) : (
            <Button label="다시 하자가 생겼어요" size="lg" onClick={() => change('open', "'미처리'로 되돌렸습니다.")} />
          )}
        </HStack>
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
