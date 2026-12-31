import { useSearchParams } from 'react-router'

/** 고른 조건과 쪽을 주소에 남겨, 상세를 보고 돌아와도 그대로다. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page'))
  return {
    get: (name: string) => params.get(name) ?? '',
    page: Number.isInteger(page) && page > 0 && page < 1_000_000 ? page : 1,
    /** 조건을 바꾸면 첫 쪽부터 다시 본다. */
    set: (changes: Record<string, string | number | null>) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.delete('page')
          for (const [name, value] of Object.entries(changes)) {
            if (value) next.set(name, String(value))
            else next.delete(name)
          }
          return next
        },
        { replace: true },
      ),
  }
}
