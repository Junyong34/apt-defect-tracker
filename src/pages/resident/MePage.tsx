import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useApi, useAuth, useQuery } from '../../api/context'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { unitName } from '../../domain/format'
import { emptyUnit, isUnitFilled, toUnitRequest } from '../auth/unitDraft'
import { UnitFields } from '../auth/UnitFields'

export function MePage() {
  const api = useApi()
  const { signOut } = useAuth()
  const act = useAction()
  const query = useQuery('me', async (a) => ({ me: await a.me(), household: await a.household() }))
  const [isChanging, setIsChanging] = useState(false)
  const [unit, setUnit] = useState(emptyUnit)
  const [isTried, setIsTried] = useState(false)

  const submit = async () => {
    setIsTried(true)
    if (!isUnitFilled(unit)) return
    if (await act(() => api.requestUnit(toUnitRequest(unit)), '호수 변경을 신청했습니다.')) {
      setIsChanging(false)
      query.reload()
    }
  }

  return (
    <Page title="내 정보" width="narrow">
      <QueryView query={query}>
        {({ me, household }) => (
          <VStack gap={5}>
            <MetadataList>
              <MetadataListItem label="이름">{me.name}</MetadataListItem>
              <MetadataListItem label="이메일">{me.email}</MetadataListItem>
              <MetadataListItem label="동·호수">{me.unit ? unitName(me.unit) : '없음'}</MetadataListItem>
              <MetadataListItem label="평면 타입">
                {me.unit?.planType ? `${me.unit.planType}${me.unit.mirrored ? ' (좌우 반전)' : ''}` : '미정'}
              </MetadataListItem>
            </MetadataList>
            {me.unit && (
              <>
                <Divider />
                <VStack gap={2}>
                  <Heading level={2}>같은 호수로 승인된 사람</Heading>
                  <Text color="secondary">모르는 사람이 있으면 관리자에게 바로 알려 주세요. 이 사람들은 우리 집 하자와 사진을 볼 수 있습니다.</Text>
                  <List edge="outset">
                    {household.map((name) => (
                      <ListItem key={name} label={name} />
                    ))}
                  </List>
                </VStack>
              </>
            )}
            <Divider />
            {me.unitRequest ? (
              <Banner status="info" title={`${unitName(me.unitRequest)}로 변경 신청 중`} description="승인될 때까지 지금 호수를 그대로 이용합니다." />
            ) : isChanging ? (
              <FormLayout defaultOptionality="required">
                <Heading level={2}>호수 변경 신청</Heading>
                <UnitFields value={unit} onChange={setUnit} showErrors={isTried} />
                <HStack gap={2}>
                  <Button label="신청" variant="primary" onClick={submit} />
                  <Button label="취소" variant="ghost" onClick={() => setIsChanging(false)} />
                </HStack>
              </FormLayout>
            ) : (
              <HStack gap={2} wrap="wrap">
                <Button label="호수 변경 신청" onClick={() => setIsChanging(true)} />
                <Button label="로그아웃" onClick={() => act(signOut)} />
              </HStack>
            )}
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
