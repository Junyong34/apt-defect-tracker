import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { FileInput } from '@astryxdesign/core/FileInput'
import { Grid } from '@astryxdesign/core/Grid'
import { SelectableCard } from '@astryxdesign/core/SelectableCard'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/ApiError'
import { useApi, usePhotosReady, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { Photo } from '../../components/Photo'
import { useAction } from '../../components/useAction'
import { MAX_PICKED_PHOTOS } from '../../domain/validate'
import { shrinkPhoto } from '../../lib/shrinkPhoto'
import { loadHome } from './loadHome'
import { NoUnit } from './NoUnit'

/** 사진을 한꺼번에 올려 두고, 하자마다 몇 장씩 골라 등록한다. 등록한 사진은 목록에서 빠진다. */
export function PhotosPage() {
  const api = useApi()
  const act = useAction()
  const navigate = useNavigate()
  const photosReady = usePhotosReady()
  const query = useQuery('photos-page', async (a) => {
    const [{ unit }, waiting] = await Promise.all([loadHome(a), a.listWaitingPhotos()])
    return { hasUnit: unit !== null, waiting }
  })
  const [picked, setPicked] = useState<string[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const [isDropping, setIsDropping] = useState(false)

  const upload = async (chosen: File | File[] | null) => {
    // 찍은 순서대로 놓아야 같은 하자의 사진이 나란히 온다.
    const files = [chosen ?? []].flat().toSorted((a, b) => a.lastModified - b.lastModified)
    if (files.length === 0) return
    setError('')
    let failed = 0
    let stopped = ''
    // 휴대폰 메모리가 모자라지 않게 한 장씩 줄여서 올린다.
    for (const [done, file] of files.entries()) {
      setProgress({ done, total: files.length })
      try {
        await api.uploadPhoto(await shrinkPhoto(file), true)
      } catch (cause) {
        if (cause instanceof ApiError && cause.code !== 'invalid') {
          stopped = `${files.length}장 중 ${done - failed}장을 올렸습니다. ${cause.message}`
          break
        }
        failed += 1
      }
    }
    setProgress(null)
    setError(stopped || (failed ? `${failed}장은 열 수 없어 올리지 못했습니다.` : ''))
    query.reload()
  }

  const drop = async () => {
    setIsDropping(false)
    if (!(await act(() => api.dropWaitingPhotos(picked), '목록에서 뺐습니다.'))) return
    setPicked([])
    query.reload()
  }

  return (
    <Page
      title="사진으로 등록"
      description={`사진을 한꺼번에 올린 다음, 하자 하나에 해당하는 사진을 ${MAX_PICKED_PHOTOS}장까지 골라 등록하세요. 등록한 사진은 목록에서 빠집니다.`}
      back={{ label: '우리 집 하자', href: paths.defects }}
    >
      <QueryView query={query}>
        {({ hasUnit, waiting }) =>
          !hasUnit ? (
            <NoUnit />
          ) : !photosReady ? (
            <EmptyState
              headingLevel={2}
              title="사진 기능을 준비하고 있습니다"
              description="지금은 글로 먼저 등록해 두세요. 준비되면 등록한 하자에 사진을 추가할 수 있습니다."
              actions={<Button label="하자 등록" variant="primary" href={paths.defectNew} />}
            />
          ) : (
            <VStack gap={5}>
              <FileInput
                label="사진 올리기"
                description="여러 장을 한 번에 고를 수 있습니다. 올린 사진은 나만 봅니다."
                placeholder={progress ? `${progress.total}장 중 ${progress.done + 1}번째 올리는 중` : '사진 고르기'}
                accept="image/*"
                isMultiple
                size="lg"
                value={null}
                onChange={upload}
                isLoading={progress !== null}
                isDisabled={progress !== null}
                status={error ? { type: 'error', message: error } : undefined}
              />
              {waiting.length === 0 ? (
                <EmptyState
                  headingLevel={2}
                  title="남은 사진이 없습니다"
                  description="사진을 올리면 여기에 모입니다. 나중에 이어서 등록해도 됩니다."
                  actions={<Button label="등록한 하자 보기" href={paths.defects} />}
                />
              ) : (
                <>
                  <Text weight="semibold">{`남은 사진 ${waiting.length}장`}</Text>
                  <Grid columns={{ minWidth: 150, max: 5 }} gap={3}>
                    {waiting.map((id, index) => {
                      const order = picked.indexOf(id)
                      return (
                        <SelectableCard
                          key={id}
                          label={`사진 ${index + 1}`}
                          padding={1}
                          isSelected={order !== -1}
                          isDisabled={order === -1 && picked.length >= MAX_PICKED_PHOTOS}
                          onChange={(isOn) => setPicked(isOn ? [...picked, id] : picked.filter((other) => other !== id))}
                        >
                          <Photo photo={{ id, kind: 'far', mark: null }} alt="" caption={order === -1 ? `사진 ${index + 1}` : `${order + 1}번째로 고름`} />
                        </SelectableCard>
                      )
                    })}
                  </Grid>
                  {picked.length > 0 && (
                    <Card padding={3} elevation="med" style={{ position: 'sticky', bottom: 'var(--photo-bar-bottom)', zIndex: 1 }}>
                      <HStack gap={2} vAlign="center">
                        <Button label="목록에서 빼기" size="lg" onClick={() => setIsDropping(true)} />
                        <StackItem size="fill">
                          <Button
                            label={`${picked.length}장으로 하자 등록`}
                            size="lg"
                            variant="primary"
                            width="100%"
                            isDisabled={progress !== null}
                            onClick={() => navigate(`${paths.defectPhotosNew}?ids=${picked.join(',')}`, { state: { isFromList: true } })}
                          />
                        </StackItem>
                      </HStack>
                    </Card>
                  )}
                </>
              )}
            </VStack>
          )
        }
      </QueryView>
      {isDropping && (
        <AlertDialog
          isOpen
          onOpenChange={setIsDropping}
          title={`사진 ${picked.length}장을 목록에서 뺄까요?`}
          description="하자로 등록하지 않을 사진만 빼 주세요. 다시 쓰려면 새로 올려야 합니다."
          cancelLabel="취소"
          actionLabel="빼기"
          onAction={drop}
        />
      )}
    </Page>
  )
}
