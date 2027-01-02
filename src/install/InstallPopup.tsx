import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { List, ListItem } from '@astryxdesign/core/List'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useState } from 'react'
import symbol from '../assets/symbol.svg'
import { useAction } from '../components/useAction'
import { hideForSevenDays, installPlatform, isInstallHidden, isOpenedAsApp, markInstalled, openInstallPrompt, type InstallPlatform } from './installState'

const guides: Record<InstallPlatform, { about: string; action: string; steps: string[]; note?: string }> = {
  android: {
    about: '홈 화면 아이콘으로 바로 열 수 있습니다.',
    action: '설치하기',
    steps: ['브라우저 메뉴(점 세 개 또는 줄 세 개)를 누릅니다.', "'앱 설치' 또는 '홈 화면에 추가'를 누릅니다."],
  },
  ios: {
    about: '홈 화면 아이콘으로 바로 열 수 있습니다.',
    action: '설치 방법 보기',
    steps: ["'공유' 버튼을 누릅니다. 보이지 않으면 주소창 옆 점 세 개를 먼저 누릅니다.", "목록을 내려 '홈 화면에 추가'를 누릅니다.", "'추가'를 누릅니다."],
    note: '설치한 앱을 처음 열면 다시 로그인해야 할 수 있습니다.',
  },
  inApp: {
    about: '지금 화면에서는 설치할 수 없습니다. 크롬이나 사파리로 열어 주세요.',
    action: '여는 방법 보기',
    steps: ["'주소 복사'를 누릅니다.", '안드로이드폰은 크롬, 아이폰은 사파리를 엽니다.', '주소창에 붙여 넣고 로그인하면 설치 안내가 다시 나옵니다.'],
  },
}

/** 휴대폰 홈 아래쪽에 띄우는 설치 안내. 내용 끝에서는 제자리에 놓여 마지막 줄을 가리지 않는다. */
export function InstallPopup() {
  const act = useAction()
  const [platform] = useState(() => installPlatform(navigator))
  const [isHidden, setIsHidden] = useState(() => {
    // 안드로이드는 앱과 브라우저가 저장소를 함께 써서, 앱으로 한 번 열면 브라우저에서도 묻지 않는다.
    if (isOpenedAsApp()) markInstalled()
    return isInstallHidden()
  })
  const [isGuideOpen, setIsGuideOpen] = useState(false)
  // 떠 있는 동안 브라우저 메뉴로 설치하면 바로 닫는다.
  useEffect(() => {
    const hide = () => setIsHidden(true)
    addEventListener('appinstalled', hide)
    return () => removeEventListener('appinstalled', hide)
  }, [])
  if (!platform || isHidden) return null

  const { about, action, steps, note } = guides[platform]
  const close = (save?: () => void) => {
    save?.()
    setIsHidden(true)
  }
  const start = async () => {
    const outcome = platform === 'android' ? await openInstallPrompt() : null
    if (outcome) close()
    else setIsGuideOpen(true)
  }

  return (
    <Card role="region" aria-label="앱 설치 안내" className="install-popup no-print" padding={4} elevation="med">
      <VStack gap={3}>
        <HStack gap={3} vAlign="center">
          <img src={symbol} alt="" width={40} />
          <StackItem size="fill">
            <VStack gap={1}>
              <Text type="large">앱처럼 설치해 보세요</Text>
              <Text color="secondary">{about}</Text>
            </VStack>
          </StackItem>
        </HStack>
        {isGuideOpen && (
          <VStack gap={2}>
            <List listStyle="decimal">
              {steps.map((step) => (
                <ListItem key={step} label={<Text>{step}</Text>} />
              ))}
            </List>
            {platform === 'inApp' && <Text color="secondary">{location.origin}</Text>}
            {note && <Text color="secondary">{note}</Text>}
          </VStack>
        )}
        <Grid columns={2} gap={2}>
          <Button label="7일간 안 보기" size="lg" width="100%" onClick={() => close(hideForSevenDays)} />
          {!isGuideOpen ? (
            <Button label={action} variant="primary" size="lg" width="100%" clickAction={start} />
          ) : platform === 'inApp' ? (
            <Button label="주소 복사" variant="primary" size="lg" width="100%" clickAction={async () => { await act(() => navigator.clipboard.writeText(location.origin), '주소를 복사했습니다.') }} />
          ) : (
            <Button label="이미 설치했어요" size="lg" width="100%" onClick={() => close(markInstalled)} />
          )}
        </Grid>
        {(platform === 'inApp' || (platform === 'ios' && !isGuideOpen)) && (
          <Button label="이미 설치했어요" variant="ghost" size="sm" width="100%" onClick={() => close(markInstalled)} />
        )}
      </VStack>
    </Card>
  )
}
