import { Button } from '@astryxdesign/core/Button'
import { signOut } from 'firebase/auth'
import { useSession } from '../auth/SessionContext'
import { auth } from '../lib/firebase'
import { MessagePage } from './MessagePage'

export function PendingPage() {
  const session = useSession()
  const isRejected = session.status === 'signedIn' && session.account.approval === 'rejected'
  return (
    <MessagePage
      title={isRejected ? '가입이 승인되지 않았습니다' : '관리자 승인을 기다리는 중입니다'}
      description={isRejected ? '관리자에게 문의해 주세요.' : '승인되면 하자 목록을 볼 수 있습니다.'}
      actions={auth && <Button label="로그아웃" onClick={() => auth && signOut(auth)} />}
    />
  )
}
