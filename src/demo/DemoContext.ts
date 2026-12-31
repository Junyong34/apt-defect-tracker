import { createContext } from 'react'
import type { Member } from '../domain/types'

export type DemoView = { uid: string | null; members: readonly Member[]; viewAs: (uid: string | null) => void }
export const DemoContext = createContext<DemoView>({ uid: null, members: [], viewAs: () => {} })
