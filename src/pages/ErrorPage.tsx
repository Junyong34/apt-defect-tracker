import { Button } from '@astryxdesign/core/Button'
import { AppFrame } from '../app/Providers'
import { paths } from '../app/paths'
import { MessagePage } from './MessagePage'

/** 화면을 그리다 오류가 나면 라우터가 기본 영어 오류 대신 띄운다. 자세한 오류는 라우터가 콘솔에 남긴다. */
export function ErrorPage() {
  return (
    <AppFrame>
      <MessagePage
        title="화면을 열지 못했습니다"
        description="인터넷 연결을 확인하고 새로고침해 주세요."
        actions={
          <>
            <Button variant="primary" label="새로고침" onClick={() => location.reload()} />
            <Button label="처음으로" href={paths.home} />
          </>
        }
      />
    </AppFrame>
  )
}
