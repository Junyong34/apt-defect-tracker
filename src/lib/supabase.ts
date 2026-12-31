import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey } = import.meta.env

/** 만료된 메일 링크를 누르면 주소 뒤에 오류가 붙어 온다. 화면이 옮겨 가면 사라지므로 먼저 읽어 둔다. */
export const hasLinkError = new URLSearchParams(location.hash.slice(1)).has('error_code')

/** Supabase 환경 변수가 없으면 null이다. 이때 앱은 로그아웃 상태로 동작한다. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null
