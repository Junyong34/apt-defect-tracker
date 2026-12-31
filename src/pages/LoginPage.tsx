import { auth } from '../lib/firebase'
import { MessagePage } from './MessagePage'

export function LoginPage() {
  return (
    <MessagePage
      title="로그인"
      description={auth ? '로그인 화면은 준비 중입니다.' : 'Firebase 설정이 필요합니다. README를 확인하세요.'}
    />
  )
}
