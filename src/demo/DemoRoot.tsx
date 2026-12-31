import { Outlet } from 'react-router'
import { DemoPanel } from './DemoPanel'
import { DemoProvider } from './DemoProvider'
import { initialViewer } from './fixtures'

export default function DemoRoot() {
  return (
    <DemoProvider viewer={initialViewer(import.meta.env.VITE_DEV_SESSION)}>
      <Outlet />
      <DemoPanel />
    </DemoProvider>
  )
}
