import type { AuthError, SupabaseClient } from '@supabase/supabase-js'
import { paths } from '../app/paths'
import { ApiError } from './ApiError'
import type { QuickInput } from '../domain/types'
import { toApiError } from './supabaseApi'
import type { AuthActions } from './types'

const messages: Record<string, string> = {
  over_email_send_rate_limit: '지금은 메일을 더 보낼 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
  over_request_rate_limit: '시도가 너무 많았습니다. 잠시 뒤 다시 시도해 주세요.',
  email_address_not_authorized: '이 주소로는 아직 메일을 보낼 수 없습니다. 관리자에게 알려 주세요.',
  email_address_invalid: '이메일 주소를 확인해 주세요.',
  anonymous_provider_disabled: '빠른 가입은 아직 준비 중입니다. 이메일로 가입해 주세요.',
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

type Watch = {
  /** 메일을 보내고 인증을 기다리는 이메일이 생기거나(가입) 없어질 때(취소) 부른다. */
  onWaiting?: (email: string | null) => void
  /** 빠른 가입과 로그인을 시작할 때와 끝났을 때 부른다. 그사이의 익명 세션은 아직 아무 회원도 아니다. */
  onQuick?: (state: 'started' | 'linked' | 'failed') => void
}

export function createSupabaseAuth(client: SupabaseClient, origin: string, { onWaiting, onQuick }: Watch = {}): AuthActions {
  /** 이 기기에 익명 세션을 만들고, DB 함수로 그 세션을 회원에게 연결한다. 판단은 모두 DB가 한다. */
  const link = async (name: 'quick_request' | 'quick_login', { dong, ho, nickname, pin }: QuickInput) => {
    onQuick?.('started')
    try {
      // 번호를 틀려 다시 누를 때는 만들어 둔 세션을 쓴다. 새로 만드는 횟수는 주소마다 제한이 있다.
      const { data } = await client.auth.getSession()
      if (!data.session?.user.is_anonymous) check((await client.auth.signInAnonymously()).error)
      const { data: answer, error } = await client.rpc(name, { dong, ho, nickname, pin })
      if (error) {
        const failure = toApiError(error)
        if (failure.code !== 'unauthenticated' && failure.code !== 'conflict') throw failure
        // 남아 있던 세션을 쓸 수 없다. 지우면 다음에 새로 만든다.
        await client.auth.signOut({ scope: 'local' })
        throw new ApiError('unavailable', '이 기기의 로그인 정보를 새로 고쳤습니다. 한 번 더 눌러 주세요.')
      }
      if (answer === 'wrong') throw new ApiError('invalid', '동·호수, 카페 닉네임과 간편번호를 확인해 주세요. 가입 신청 중이라면 승인 후 다시 시도해 주세요.')
      if (answer === 'locked') throw new ApiError('unavailable', '여러 번 틀려 잠시 막혔습니다. 15분 뒤에 다시 해 주세요. 하루에 10번 틀리면 다음 날까지 막힙니다.')
      onQuick?.('linked')
    } catch (cause) {
      onQuick?.('failed')
      throw cause
    }
  }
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
      onWaiting?.(email)
    },
    quickSignUp: (input) => link('quick_request', input),
    quickSignIn: (input) => link('quick_login', input),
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
      onWaiting?.(null)
      // 기본값은 모든 기기에서 로그아웃이므로 이 기기만 지정한다.
      check((await client.auth.signOut({ scope: 'local' })).error)
    },
  }
}
