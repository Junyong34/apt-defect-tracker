import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import type { DefectInput, Scope } from '../../domain/types'
import { NotFoundPage } from '../NotFoundPage'
import { DefectForm } from './DefectForm'
import { loadHome } from './loadHome'

const texts: Record<Scope, { title: string; editTitle: string; back: { label: string; href: string } }> = {
  unit: { title: '하자 등록', editTitle: '하자 수정', back: { label: '우리 집 하자', href: paths.defects } },
  common: { title: '공용부 하자 올리기', editTitle: '공용부 글 수정', back: { label: '공용부 하자', href: paths.common } },
  type: { title: '우리 타입에 올리기', editTitle: '타입 글 수정', back: { label: '우리 타입 하자', href: paths.commonType } },
}

const inputOf = ({ space, placeDetail, part, symptom, trade, note, foundOn, pin, photos }: DefectInput): DefectInput => ({
  space, placeDetail, part, symptom, trade, note, foundOn, pin, photos,
})

function NewDefectPage({ scope }: { scope: Scope }) {
  const api = useApi()
  const act = useAction()
  const navigate = useNavigate()
  const from = useSearchParams()[0].get('from')
  const query = useQuery(`new-${from}`, async (a) => {
    const [home, source] = await Promise.all([loadHome(a), from && scope === 'type' ? a.getDefect(from) : null])
    // 집 안이 보일 수 있으므로 사진은 자동으로 옮기지 않는다.
    return { ...home, initial: source ? { ...inputOf(source), photos: [] } : undefined }
  })

  const submit = async (input: DefectInput) => {
    let id = ''
    const isSaved = await act(
      async () => {
        id = await { unit: api.createDefect, common: api.createCommon, type: api.createType }[scope](input)
      },
      scope === 'unit' ? '하자를 등록했습니다.' : '관리자에게 승인을 요청했습니다.',
    )
    if (isSaved) navigate(scope === 'unit' ? paths.defect(id) : paths.commonMine, { replace: true })
  }

  return (
    <Page 
      title={texts[scope].title}
      description={
        scope === 'type'
          ? `같은 ${query.data?.unit?.planType ?? ''} 입주민에게 물어보는 글입니다.${from ? ' 우리 집 하자의 내용을 옮겼고 사진은 옮기지 않았습니다.' : ''}`
          : undefined
      }
      back={texts[scope].back}
      width="narrow"
    >
      <QueryView query={query}>
        {({ unit, plan, initial }) =>
          scope !== 'common' && !plan ? (
            <EmptyState headingLevel={2} title="연결된 호수나 도면이 없습니다" description="관리자가 호수와 평면 타입을 확인하면 등록할 수 있습니다." />
          ) : (
            <DefectForm
              scope={scope}
              plan={plan}
              mirrored={unit?.mirrored ?? false}
              initial={initial}
              submitLabel={scope === 'unit' ? '등록하기' : '승인 요청하기'}
              onSubmit={submit}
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
  const navigate = useNavigate()
  const query = useQuery(`edit-${id}`, async (a) => ({ defect: await a.getDefect(id), ...(await loadHome(a)) }))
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
        {({ defect, unit, plan }) => (
          <DefectForm
            scope={defect.scope}
            plan={plan}
            mirrored={unit?.mirrored ?? false}
            initial={defect}
            submitLabel={scope === 'unit' ? '저장하기' : '다시 승인 요청하기'}
            onSubmit={async (input) => {
              if (await act(() => api.updateDefect(id, input), '저장했습니다.')) navigate(detail, { replace: true })
            }}
          />
        )}
      </QueryView>
    </Page>
  )
}

export const NewUnitDefectPage = () => <NewDefectPage scope="unit" />
export const NewCommonDefectPage = () => <NewDefectPage scope="common" />
export const NewTypeDefectPage = () => <NewDefectPage scope="type" />
export const EditUnitDefectPage = () => <EditDefectPage scope="unit" />
export const EditCommonDefectPage = () => <EditDefectPage scope="common" />
