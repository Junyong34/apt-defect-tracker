import type { Account } from './access'

/**
 * 승인 상태와 역할을 읽는 유일한 지점이다.
 * 저장소가 정해지기 전에는 모든 계정을 승인 대기로 본다.
 */
export async function loadAccount(_uid: string): Promise<Account> {
  return { approval: 'pending', role: 'resident' }
}
