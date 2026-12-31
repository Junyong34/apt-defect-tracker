import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { List, ListItem } from '@astryxdesign/core/List'
import { Text } from '@astryxdesign/core/Text'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { defectTitle, shortDate, todayInSeoul } from '../../domain/format'
import { RESTORE_DAYS, restoreDaysLeft } from '../../domain/policy'
import type { Scope } from '../../domain/types'

const scopeLabel: Record<Scope, string> = { unit: '우리 집', common: '아파트 시설', type: '우리 타입' }

export function DeletedPage() {
  const api = useApi()
  const act = useAction()
  const query = useQuery('deleted', (a) => a.listDeleted())
  const today = todayInSeoul()
  return (
    <Page title="지운 글" description={`지운 지 ${RESTORE_DAYS}일이 지나면 사진까지 완전히 지워집니다.`} back={{ label: '우리 집 하자', href: paths.defects }} width="narrow">
      <QueryView query={query}>
        {(defects) =>
          defects.length === 0 ? (
            <EmptyState headingLevel={2} title="지운 글이 없습니다" />
          ) : (
            <List hasDividers edge="flush">
              {defects.map((defect) => (
                <ListItem
                  key={defect.id}
                  label={
                    <Text weight="semibold">
                      {defect.no}. {defectTitle(defect)}
                    </Text>
                  }
                  description={`${scopeLabel[defect.scope]} · ${shortDate(defect.deletedOn)} 삭제 · ${restoreDaysLeft(defect.deletedOn!, today)}일 남음`}
                  endContent={
                    <Button
                      label="되살리기"
                      clickAction={async () => {
                        if (await act(() => api.restoreDefect(defect.id), '글을 되살렸습니다.')) query.reload()
                      }}
                    />
                  }
                />
              ))}
            </List>
          )
        }
      </QueryView>
    </Page>
  )
}
