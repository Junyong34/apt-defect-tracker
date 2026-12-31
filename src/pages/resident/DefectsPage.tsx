import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { Link } from '@astryxdesign/core/Link'
import { HStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { Page, QueryView } from '../../components/Page'
import { StatusFilter } from '../../components/StatusFilter'
import { isStatus } from '../../domain/format'

export function DefectsPage() {
  const query = useQuery('defects', (api) => api.listDefects())
  const [params, setParams] = useSearchParams()
  const [space, setSpace] = useState<string | null>(null)
  const wanted = params.get('status')
  const status = isStatus(wanted) ? wanted : 'all'

  return (
    <Page title="우리 집 하자" actions={<Button label="하자 등록" variant="primary" size="lg" href={paths.defectNew} />}>
      <QueryView query={query}>
        {(defects) => (
          <>
            <HStack gap={3} wrap="wrap" vAlign="center">
              <StatusFilter value={status} onChange={(next) => setParams(next === 'all' ? {} : { status: next }, { replace: true })} />
              <Selector
                label="공간"
                isLabelHidden
                hasClear
                placeholder="모든 공간"
                width={180}
                options={[...new Set(defects.map((d) => d.space))].sort()}
                value={space}
                onChange={setSpace}
              />
            </HStack>
            <DefectList
              defects={defects.filter((d) => (status === 'all' || d.status === status) && (!space || d.space === space))}
              hrefOf={(d) => paths.defect(d.id)}
              emptyTitle={defects.length ? '조건에 맞는 하자가 없습니다' : '아직 등록한 하자가 없습니다'}
              emptyDescription={defects.length ? '다른 상태나 공간을 골라 보세요.' : '사진과 위치를 남겨 두면 리포트로 출력할 수 있습니다.'}
            />
            <Text>
              <Link href={paths.defectsDeleted}>지운 글 보기</Link>
            </Text>
          </>
        )}
      </QueryView>
    </Page>
  )
}
