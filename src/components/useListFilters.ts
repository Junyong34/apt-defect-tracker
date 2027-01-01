import { useSearchParams } from 'react-router'
import { isStatus } from '../domain/format'

/** 목록과 상세가 같은 검색 조건을 사용한다. 주소는 각 화면의 경로 상수로 고정한다. */
export function useListFilters() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status')
  const search = params.toString()
  return {
    search: search ? `?${search}` : '',
    get: (name: string) => params.get(name) ?? '',
    status: isStatus(status) ? status : ('all' as const),
    set: (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params)
      for (const [name, value] of Object.entries(changes)) {
        // tab=all은 전체 목록을 뜻한다. 처리 상태만 '전체'가 기본값이다.
        if (!value || (name === 'status' && value === 'all')) next.delete(name)
        else next.set(name, value)
      }
      setParams(next, { replace: true })
    },
  }
}
