import type { AuthError, SupabaseClient } from '@supabase/supabase-js'
import { paths } from '../app/paths'
import { ApiError } from './ApiError'
import type { AuthActions } from './types'

const messages: Record<string, string> = {
  over_email_send_rate_limit: '지금은 메일을 더 보낼 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
  over_request_rate_limit: '시도가 너무 많았습니다. 잠시 뒤 다시 시도해 주세요.',
  email_address_not_authorized: '이 주소로는 아직 메일을 보낼 수 없습니다. 관리자에게 알려 주세요.',
  email_address_invalid: '이메일 주소를 확인해 주세요.',
  signup_disabled: '지금은 가입을 받지 않습니다.',
  weak_password: '추측하기 쉬운 비밀번호입니다. 더 길고 다른 것으로 정해 주세요.',
  same_password: '지금 쓰는 비밀번호와 다른 것으로 정해 주세요.',
  reauthentication_needed: "로그인한 지 오래되어 바꿀 수 없습니다. 로그아웃한 뒤 '비밀번호를 잊었어요'에서 새 링크를 받아 주세요.",
}

const isOffline = (error: AuthError) => error.name === 'AuthRetryableFetchError'

function check(error: AuthError | null, fallback = '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.') {
  if (!error) return
  if (isOffline(error)) throw new ApiError('unavailable', '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
  const message = messages[error.code ?? '']
  throw new ApiError(message ? 'unavailable' : 'invalid', message ?? fallback)
}

/** onWaiting은 메일을 보내고 인증을 기다리는 이메일이 생기거나(가입) 없어질 때(취소) 부른다. */
export function createSupabaseAuth(client: SupabaseClient, origin: string, onWaiting: (email: string | null) => void): AuthActions {
  const emailRedirectTo = `${origin}${paths.newPassword}`
  return {
    signIn: async (email, password) => check((await client.auth.signInWithPassword({ email, password })).error),
    signUp: async ({ email, name, relation, unit }) => {
      // 인증 전에 비밀번호를 받으면, 남의 이메일로 먼저 가입해 둔 사람의 비밀번호가 주인이 인증한 뒤에 살아난다.
      // 그래서 아무도 모르는 값을 넣고, 메일을 받은 사람이 링크를 누른 뒤에 직접 정하게 한다.
      const password = `${crypto.randomUUID()}aA1!`
      const { error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo, data: { name, relation, unit, needsPassword: true } },
      })
      // 서버 설정에 따라 이미 가입한 이메일임을 알려오기도 한다. 화면에는 드러내지 않는다.
      if (error?.code !== 'user_already_exists') check(error)
      onWaiting(email)
    },
    resendEmail: async (email) => check((await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo } })).error),
    resetPassword: async (email) => {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: emailRedirectTo })
      // 가입한 이메일에서만 나는 오류가 있다. 화면에 옮기면 가입 여부가 드러나므로 연결 실패만 알린다.
      if (error && isOffline(error)) check(error)
      else if (error) console.warn('비밀번호 재설정 메일:', error.code)
    },
    // 다른 기기의 로그인은 서버가 함께 끊는다(supabase/tests에서 확인).
    setPassword: async (password) => check((await client.auth.updateUser({ password, data: { needsPassword: false } })).error),
    signOut: async () => {
      onWaiting(null)
      // 기본값은 모든 기기에서 로그아웃이므로 이 기기만 지정한다.
      check((await client.auth.signOut({ scope: 'local' })).error)
    },
  }
}
