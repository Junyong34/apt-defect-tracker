import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useNavigate, useParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import type { DefectInput, Scope } from '../../domain/types'
import { NotFoundPage } from '../NotFoundPage'
import { DefectForm } from './DefectForm'
import { loadHome } from './loadHome'

const listOf = (scope: Scope) =>
  scope === 'unit'
    ? { label: '우리 집 하자', href: paths.defects }
    : { label: '공용부 하자', href: paths.common }

function NewDefectPage({ scope }: { scope: Scope }) {
  const api = useApi()
  const act = useAction()
  const navigate = useNavigate()
  const query = useQuery('home', loadHome)

  const submit = async (input: DefectInput) => {
    let id = ''
    const isSaved = await act(
      async () => {
        id = await (scope === 'unit' ? api.createDefect(input) : api.createCommon(input))
      },
      scope === 'unit' ? '하자를 등록했습니다.' : '관리자에게 승인을 요청했습니다.',
    )
    if (isSaved) navigate(scope === 'unit' ? paths.defect(id) : paths.commonMine, { replace: true })
  }

  return (
    <Page title={scope === 'unit' ? '하자 등록' : '공용부 하자 올리기'} back={listOf(scope)} width="narrow">
      <QueryView query={query}>
        {({ unit, plan }) =>
          scope === 'unit' && !plan ? (
            <EmptyState headingLevel={2} title="연결된 호수나 도면이 없습니다" description="관리자가 호수와 평면 타입을 확인하면 등록할 수 있습니다." />
          ) : (
            <DefectForm
              scope={scope}
              plan={plan}
              mirrored={unit?.mirrored ?? false}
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

  if (query.data && (query.data.defect.scope !== scope || !query.data.defect.canEdit)) return <NotFoundPage />
  return (
    <Page
      title={scope === 'unit' ? '하자 수정' : '공용부 글 수정'}
      description={scope === 'common' ? '고친 글은 다시 승인받을 때까지 다른 입주민에게 보이지 않습니다.' : undefined}
      back={{ label: '돌아가기', href: detail }}
      width="narrow"
    >
      <QueryView query={query}>
        {({ defect, unit, plan }) => (
          <DefectForm
            scope={scope}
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
export const EditUnitDefectPage = () => <EditDefectPage scope="unit" />
export const EditCommonDefectPage = () => <EditDefectPage scope="common" />
