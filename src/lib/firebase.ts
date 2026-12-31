import { initializeApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'

const env = import.meta.env

/** Firebase 환경 변수가 없으면 null이다. 이때 앱은 로그아웃 상태로 동작한다. */
export const auth: Auth | null = env.VITE_FIREBASE_API_KEY
  ? getAuth(
      initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      }),
    )
  : null
