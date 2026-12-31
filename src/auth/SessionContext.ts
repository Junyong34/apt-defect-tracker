import { createContext, use } from 'react'
import type { Session } from './access'

export const SessionContext = createContext<Session>({ status: 'loading' })

export function useSession(): Session {
  return use(SessionContext)
}
