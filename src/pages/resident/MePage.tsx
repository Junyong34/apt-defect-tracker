import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { LogOut } from 'lucide-react'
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
    <Page
      title="내 정보"
      width="narrow"
      actions={<Button label="로그아웃" icon={<Icon icon={LogOut} size="sm" />} clickAction={async () => { await act(signOut) }} />}
    >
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
                  <List edge="flush">
                    {household.map((name) => (
                      <ListItem key={name} label={name} />
                    ))}
                  </List>
                </VStack>
              </>
            )}
            <Divider />
            {me.unitRequest ? (
              <Banner
                status="info"
                title={me.unit ? `${unitName(me.unitRequest)}로 변경 신청 중` : `${unitName(me.unitRequest)} 신청 중`}
                description={me.unit ? '승인될 때까지 지금 호수를 그대로 이용합니다.' : '관리자가 승인하면 우리 집 하자를 등록할 수 있습니다.'}
              />
            ) : isChanging ? (
              <VStack gap={3}>
                <Heading level={2}>{me.unit ? '호수 변경 신청' : '호수 신청'}</Heading>
                <UnitFlow
                  onDone={() => {
                    setIsChanging(false)
                    query.reload()
                  }}
                />
                <HStack>
                  <Button className="flush-start" label={me.unit ? '변경하지 않기' : '신청하지 않기'} variant="ghost" onClick={() => setIsChanging(false)} />
                </HStack>
              </VStack>
            ) : (
              <HStack gap={2} wrap="wrap">
                <Button label={me.unit ? '호수 변경 신청' : '호수 신청'} onClick={() => setIsChanging(true)} />
              </HStack>
            )}
            <Link href={paths.privacy} className="standalone-link">
              개인정보 안내
            </Link>
          </VStack>
        )}
      </QueryView>
    </Page>
  )
}
