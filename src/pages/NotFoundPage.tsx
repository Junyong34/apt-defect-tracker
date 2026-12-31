import { Button } from '@astryxdesign/core/Button'
import { paths } from '../app/paths'
import { MessagePage } from './MessagePage'

export function NotFoundPage() {
  return (
    <MessagePage
      title="페이지를 찾을 수 없습니다"
      description="주소를 다시 확인해 주세요."
      actions={<Button label="처음으로" href={paths.home} />}
    />
  )
}
