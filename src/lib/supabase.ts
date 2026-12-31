import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey } = import.meta.env

/** Supabase 환경 변수가 없으면 null이다. 이때 앱은 로그아웃 상태로 동작한다. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null
