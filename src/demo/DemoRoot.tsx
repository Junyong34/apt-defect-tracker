import { Outlet } from 'react-router'
import { DemoPanel } from './DemoPanel'
import { DemoProvider } from './DemoProvider'
import type { PlanType } from '../domain/types'
import { createDemoDb, initialViewer } from './fixtures'

/** 실제 동·호수 표도 저장소에 올리지 않는다. private/units.json이 있으면 지어낸 호수에 더한다. */
const tables = import.meta.glob<[dong: number, ho: number, planType: PlanType, mirrored: boolean][]>('/private/units.json', {
  eager: true,
  import: 'default',
})
const db = createDemoDb()
for (const [dong, ho, planType, mirrored] of Object.values(tables).flat()) {
  db.units.push({ id: `unit-${dong}-${ho}`, dong, ho, planType, mirrored, isOrientationChecked: false })
}

export default function DemoRoot() {
  return (
    <DemoProvider db={db} viewer={initialViewer(import.meta.env.VITE_DEV_SESSION)}>
      <DemoPanel />
      <Outlet />
    </DemoProvider>
  )
}
