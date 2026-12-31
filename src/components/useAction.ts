import { useToast } from '@astryxdesign/core/Toast'
import { ApiError } from '../api/ApiError'

/** 요청을 보내고 결과를 알린다. 성공했을 때만 true */
export function useAction() {
  const toast = useToast()
  return async (run: () => Promise<unknown>, success?: string): Promise<boolean> => {
    try {
      await run()
      if (success) toast({ body: success })
      return true
    } catch (cause) {
      toast({ body: cause instanceof ApiError ? cause.message : '처리하지 못했습니다. 다시 시도해 주세요.', type: 'error' })
      return false
    }
  }
}
