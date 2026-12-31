import { useRoutes } from 'react-router'
import { adminGuides } from '../help/adminGuides'
import { GuideContext } from '../help/GuideContext'
import { adminRoutes } from './adminRoutes'

/** /admin 아래 화면. 별도 파일로 나뉘어 관리자 화면을 열 때만 내려받는다. */
export default function AdminApp() {
  return <GuideContext value={adminGuides}>{useRoutes(adminRoutes)}</GuideContext>
}
