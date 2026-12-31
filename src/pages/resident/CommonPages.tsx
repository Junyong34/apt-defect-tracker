import { Button } from '@astryxdesign/core/Button'
import { HStack, StackItem } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { useNavigate } from 'react-router'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { DefectList } from '../../components/DefectList'
import { Page, QueryView } from '../../components/Page'

function CommonListPage({ isMine }: { isMine: boolean }) {
  const navigate = useNavigate()
  const query = useQuery(`common-${isMine}`, (api) => (isMine ? api.listMyCommon() : api.listCommon()))
  return (
    <Page
      title="공용부 하자"
      description="주차장, 엘리베이터처럼 함께 쓰는 곳의 하자입니다."
      actions={<Button label="하자 올리기" variant="primary" size="lg" href={paths.commonNew} />}
    >
      <HStack>
        <StackItem size="fill">
          <TabList value={isMine ? paths.commonMine : paths.common} onChange={(path) => navigate(path)} hasDivider>
            <Tab value={paths.common} label="공개된 하자" />
            <Tab value={paths.commonMine} label="내가 올린 글" />
          </TabList>
        </StackItem>
      </HStack>
      <QueryView query={query}>
        {(defects) => (
          <DefectList
            defects={defects}
            showReview={isMine}
            hrefOf={(d) => paths.commonDefect(d.id)}
            emptyTitle={isMine ? '올린 글이 없습니다' : '공개된 공용부 하자가 없습니다'}
            emptyDescription="올린 글은 관리자가 승인하면 모두에게 공개됩니다."
          />
        )}
      </QueryView>
    </Page>
  )
}

export const CommonPage = () => <CommonListPage isMine={false} />
export const MyCommonPage = () => <CommonListPage isMine />
