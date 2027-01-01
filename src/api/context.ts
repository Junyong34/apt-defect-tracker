import { createContext, use, useCallback, useEffect, useState } from 'react'
import { ApiError } from './ApiError'
import type { Api, AuthActions } from './types'

const notReady = () => Promise.reject(new ApiError('unavailable', '아직 연결되지 않은 기능입니다.'))

/** 서버를 붙이기 전의 운영 빌드에서는 모든 요청이 실패한다. */
export const unavailableApi = new Proxy({} as Api, { get: () => notReady })

export const ApiContext = createContext<Api>(unavailableApi)
export const useApi = () => use(ApiContext)

export const unavailableAuth: AuthActions = {
  signIn: notReady,
  signUp: notReady,
  quickSignUp: notReady,
  quickSignIn: notReady,
  resetPassword: notReady,
  resendEmail: notReady,
  setPassword: notReady,
  signOut: notReady,
}
export const AuthContext = createContext<AuthActions>(unavailableAuth)
export const useAuth = () => use(AuthContext)

export type QueryState<T> = { data?: T; error?: ApiError; /** data가 아직 이전 key의 것이다. */ isStale?: boolean; reload: () => void }

/** key가 바뀌면 다시 읽는다. 이전 key의 늦은 응답은 버린다. keepsPrevious면 새 값이 올 때까지 이전 값을 보여준다. */
export function useQuery<T>(key: string, load: (api: Api) => Promise<T>, { keepsPrevious = false, enabled = true } = {}): QueryState<T> {
  const api = useApi()
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState<{ api: Api; key: string; data?: T; error?: ApiError }>()
  const reload = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!enabled) return
    let isCurrent = true
    load(api).then(
      (data) => isCurrent && setResult({ api, key, data }),
      (cause: unknown) => {
        const error = cause instanceof ApiError ? cause : new ApiError('unavailable', '불러오지 못했습니다.')
        if (isCurrent) setResult({ api, key, error })
      },
    )
    return () => {
      isCurrent = false
    }
    // load는 매 렌더마다 새 함수이므로 key가 대신한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key, tick, enabled])

  const isFresh = enabled && result?.api === api && result.key === key
  // 다른 사람으로 로그인하면 api가 바뀐다. 그때는 이전 사람의 자료를 남기지 않는다.
  const isStale = enabled && keepsPrevious && !isFresh && result?.api === api && result.data !== undefined
  return { data: isFresh || isStale ? result?.data : undefined, error: isFresh ? result.error : undefined, isStale, reload }
}
