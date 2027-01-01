import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import type { DefectInput, Scope } from '../../domain/types'
import { MAX_PICKED_PHOTOS } from '../../domain/validate'
import { NotFoundPage } from '../NotFoundPage'
import { NoUnit } from './NoUnit'
import { DefectForm } from './DefectForm'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'

const texts: Record<Scope, { title: string; editTitle: string; back: { label: string; href: string } }> = {
  unit: { title: '하자 등록', editTitle: '하자 수정', back: { label: '우리 집 하자', href: paths.defects } },
  common: { title: '공용부 하자 올리기', editTitle: '공용부 글 수정', back: { label: '공용부 하자', href: paths.common } },
  type: { title: '우리 타입에 올리기', editTitle: '타입 글 수정', back: { label: '우리 타입 하자', href: paths.commonType } },
}

const inputOf = ({ space, placeDetail, part, partDetail, symptom, symptomDetail, trade, note, foundOn, pin, photos }: DefectInput): DefectInput => ({
  space, placeDetail, part, partDetail, symptom, symptomDetail, trade, note, foundOn, pin, photos,
})

/** scope가 null이면 시설과 타입 중 무엇을 올릴지 폼에서 고른다. */
function NewDefectPage({ scope }: { scope: Scope | null }) {
  const api = useApi()
  const act = useAction()
  const [searchParams] = useSearchParams()
  const from = searchParams.get('from')
  const presetSpace = scope === 'unit' ? (searchParams.get('space') ?? '') : ''
  const query = useQuery(`new-${from}`, async (a) => {
    const [home, source, defects] = await Promise.all([
      loadHome(a),
      from && scope === 'type' ? a.getDefect(from) : null,
      scope === 'unit' ? a.listDefects() : Promise.resolve([]),
    ])
    // 집 안이 보일 수 있으므로 사진은 자동으로 옮기지 않는다.
    return { ...home, initial: source ? { ...inputOf(source), photos: [] } : undefined, existingPins: pinsOf(defects) }
  })

  // 우리 집 하자를 옮겨 온 글은 타입 이웃에게만 물어본다. 모두에게 공개되는 시설 글로 바꾸지 못하게 한다.
  const canPickScope = scope !== 'unit' && !from
  const text = texts[scope ?? 'common']

  const submit = async (input: DefectInput, picked: Scope) => {
    let id = ''
    const isSaved = await act(
      async () => {
        id = await { unit: api.createDefect, common: api.createCommon, type: api.createType }[picked](input)
      },
      picked === 'unit' ? '하자를 등록했습니다.' : '관리자에게 승인을 요청했습니다.',
    )
    return isSaved ? { to: picked === 'unit' ? paths.defect(id) : paths.commonMine, below: texts[picked].back.href } : null
  }

  return (
    <Page
      title={canPickScope ? '하자 올리기' : text.title}
      description={
        scope === 'type' && from
          ? `같은 ${query.data?.unit?.planType ?? ''} 입주민에게 물어보는 글입니다. 우리 집 하자의 내용을 옮겼고 사진은 옮기지 않았습니다.`
          : undefined
      }
      back={text.back}
      width="narrow"
    >
      <QueryView query={query}>
        {({ unit, plan, initial, existingPins }) =>
          (scope === 'unit' && !unit) || (scope === 'type' && !unit?.planType) ? (
            <NoUnit />
          ) : (
            <DefectForm
              scope={scope}
              canPickScope={canPickScope}
              planType={unit?.planType}
              plan={plan}
              mirrored={unit?.mirrored ?? false}
              existingPins={existingPins}
              initial={initial}
              initialSpace={presetSpace}
              submitLabel={scope === 'unit' ? '등록하기' : '승인 요청하기'}
              onSubmit={submit}
            />
          )
        }
      </QueryView>
    </Page>
  )
}

/** 사진 목록에서 고른 사진으로 등록한다. 끝나면 목록으로 돌아가 남은 사진을 이어서 등록한다. */
export function NewDefectFromPhotosPage() {
  const api = useApi()
  const act = useAction()
  const ids = useSearchParams()[0].get('ids') ?? ''
  // 단계를 옮기면 방문 기록의 값이 바뀌므로 처음 들어올 때의 값을 쓴다.
  const { state } = useLocation()
  const [isFromList] = useState(() => (state as { isFromList?: boolean } | null)?.isFromList === true)
  const query = useQuery(`from-photos-${ids}`, async (a) => {
    const [home, waiting, defects] = await Promise.all([loadHome(a), a.listWaitingPhotos(), a.listDefects()])
    // 뒤로 가기로 다시 열어도 이미 등록한 사진은 쓰지 않는다.
    const photos = [...new Set(ids.split(','))].filter((id) => waiting.includes(id)).slice(0, MAX_PICKED_PHOTOS)
    return {
      ...home,
      existingPins: pinsOf(defects),
      photos: photos.map((id, index) => ({ id, kind: index === 0 ? ('far' as const) : ('near' as const), mark: null })),
    }
  })

  return (
    <Page title="하자 등록" back={{ label: '사진 다시 고르기', href: paths.defectPhotos }} width="narrow">
      <QueryView query={query}>
        {({ unit, plan, photos, existingPins }) =>
          !unit ? (
            <NoUnit />
          ) : photos.length === 0 ? (
            <EmptyState
              headingLevel={2}
              title="등록할 사진이 없습니다"
              description="이미 등록했거나 목록에서 뺀 사진입니다."
              actions={<Button label="사진 고르러 가기" variant="primary" href={paths.defectPhotos} />}
            />
          ) : (
            <DefectForm
              scope="unit"
              plan={plan}
              mirrored={unit.mirrored}
              existingPins={existingPins}
              initialPhotos={photos}
              isPhotoFirst
              submitLabel="등록하고 사진 목록으로"
              onSubmit={async (input) => ((await act(() => api.createDefect(input), '하자를 등록했습니다.')) ? { to: paths.defectPhotos, isBack: isFromList } : null)}
            />
          )
        }
      </QueryView>
    </Page>
  )
}

function EditDefectPage({ scope }: { scope: Scope }) {
  const { id = '' } = useParams()
  const api = useApi()
  const act = useAction()
  const query = useQuery(`edit-${id}`, async (a) => {
    const [defect, home, defects] = await Promise.all([
      a.getDefect(id),
      loadHome(a),
      scope === 'unit' ? a.listDefects() : Promise.resolve([]),
    ])
    return { defect, ...home, existingPins: pinsOf(defects.filter((d) => d.id !== id)) }
  })
  const detail = scope === 'unit' ? paths.defect(id) : paths.commonDefect(id)

  const actual = query.data?.defect.scope ?? scope
  if (query.data && ((query.data.defect.scope === 'unit') !== (scope === 'unit') || !query.data.defect.canEdit)) return <NotFoundPage />
  return (
    <Page
      title={texts[actual].editTitle}
      description={
        actual === 'unit'
          ? undefined
          : `고친 글은 다시 승인받을 때까지 다른 입주민에게 보이지 않습니다.${actual === 'type' ? " 이웃이 누른 '우리 집도 있어요'도 처음부터 다시 셉니다." : ''}`
      }
      back={{ label: '돌아가기', href: detail }}
      width="narrow"
    >
      <QueryView query={query}>
        {({ defect, unit, plan, existingPins }) => (
          <DefectForm
            scope={defect.scope}
            plan={plan}
            mirrored={unit?.mirrored ?? false}
            existingPins={existingPins}
            initial={defect}
            submitLabel={scope === 'unit' ? '저장하기' : '다시 승인 요청하기'}
            onSubmit={async (input) => ((await act(() => api.updateDefect(id, input), '저장했습니다.')) ? { to: detail } : null)}
          />
        )}
      </QueryView>
    </Page>
  )
}

export const NewUnitDefectPage = () => <NewDefectPage scope="unit" />
/** '아파트 시설'은 처음 열리는 탭이라 일부러 고른 것인지 알 수 없다. 그래서 미리 골라 두지 않는다. */
export const NewCommonDefectPage = () => <NewDefectPage scope={null} />
export const NewTypeDefectPage = () => <NewDefectPage scope="type" />
export const EditUnitDefectPage = () => <EditDefectPage scope="unit" />
export const EditCommonDefectPage = () => <EditDefectPage scope="common" />
