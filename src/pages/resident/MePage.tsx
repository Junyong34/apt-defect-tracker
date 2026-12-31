import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useAuth, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { Page, QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { unitName } from '../../domain/format'
import { UnitFlow } from '../auth/UnitFlow'

export function MePage() {
  const { signOut } = useAuth()
  const act = useAction()
  const query = useQuery('me', async (a) => ({ me: await a.me(), household: await a.household() }))
  const [isChanging, setIsChanging] = useState(false)

  return (
    <Page title="내 정보" width="narrow">
      <QueryView query={query}>
        {({ me, household }) => (
          <VStack gap={5}>
            <MetadataList>
              <MetadataListItem label={me.quickCode ? '카페 닉네임' : '이름'}>{me.name}</MetadataListItem>
              {!me.quickCode && <MetadataListItem label="이메일">{me.email}</MetadataListItem>}
              <MetadataListItem label="동·호수">{me.unit ? unitName(me.unit) : '없음'}</MetadataListItem>
              <MetadataListItem label="평면 타입">
                {me.unit?.planType ? `${me.unit.planType}${me.unit.mirrored ? ' (좌우 반전)' : ''}` : '미정'}
              </MetadataListItem>
            </MetadataList>
            {me.quickCode && <Text color="secondary">다른 기기에서는 로그인 화면에 동·호수, 카페 닉네임, 간편번호를 넣으면 됩니다. 간편번호를 바꾸려면 로그아웃한 뒤 같은 닉네임으로 빠른 가입을 다시 신청해 주세요.</Text>}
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
              <VStack gap={3}>
                <Heading level={2}>호수 변경 신청</Heading>
                <UnitFlow
                  onDone={() => {
                    setIsChanging(false)
                    query.reload()
                  }}
                />
                <HStack>
                  <Button label="변경하지 않기" variant="ghost" onClick={() => setIsChanging(false)} />
                </HStack>
              </VStack>
            ) : (
              <HStack gap={2} wrap="wrap">
                <Button label="호수 변경 신청" onClick={() => setIsChanging(true)} />
                <Button label="로그아웃" onClick={() => act(signOut)} />
              </HStack>
            )}
            <Link href={paths.privacy}>개인정보 안내</Link>
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
