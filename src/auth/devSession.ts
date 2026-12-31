import type { Session } from './access'

export function parseDevSession(value: string | undefined): Session | null {
  const email = 'dev@example.com'
  switch (value) {
    case 'pending':
      return { status: 'signedIn', email, account: { approval: 'pending', role: 'resident' } }
    case 'resident':
    case 'admin':
      return { status: 'signedIn', email, account: { approval: 'approved', role: value } }
    default:
      return null
  }
}
