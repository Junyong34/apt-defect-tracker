import { useRoutes } from 'react-router'
import { AdminLayout } from '../layouts/AdminLayout'
import { AdminHomePage } from '../pages/admin/AdminHomePage'
import { NotFoundPage } from '../pages/NotFoundPage'

/** /admin 아래 화면. 별도 파일로 나뉘어 관리자 화면을 열 때만 내려받는다. */
export default function AdminApp() {
  return useRoutes([
    { Component: AdminLayout, children: [{ index: true, Component: AdminHomePage }] },
    { path: '*', Component: NotFoundPage },
  ])
}
