/** 설치한 기기에는 다시 묻지 않는다. */
const INSTALLED_KEY = 'app-installed'
const HIDDEN_UNTIL_KEY = 'app-install-hidden-until'
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000

export const markInstalled = () => localStorage.setItem(INSTALLED_KEY, '1')
export const hideForSevenDays = (now = Date.now()) => localStorage.setItem(HIDDEN_UNTIL_KEY, String(now + SEVEN_DAYS))
export const isInstallHidden = (now = Date.now()) =>
  localStorage.getItem(INSTALLED_KEY) !== null || Number(localStorage.getItem(HIDDEN_UNTIL_KEY)) > now

/** inApp은 카페나 카카오톡처럼 앱 안에서 열린 화면이다. 여기서는 설치할 수 없다. */
export type InstallPlatform = 'android' | 'ios' | 'inApp'

/** 휴대폰과 태블릿이 아니면 null */
export function installPlatform({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): InstallPlatform | null {
  const isAndroid = /Android/.test(userAgent)
  // 아이패드는 자기를 맥이라고 적는다. 터치되는 맥은 없다.
  const isIos = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  if (!isAndroid && !isIos) return null
  // 안드로이드의 앱 안 화면은 wv를 적고, 아이폰의 앱 안 화면은 Safari를 적지 않는다.
  const isInApp = /NAVER\(inapp|KAKAOTALK|DaumApps|Instagram|FBA[NV]|Line\//i.test(userAgent) || (isAndroid ? /; wv\)/ : /^(?!.*Safari\/)/).test(userAgent)
  return isInApp ? 'inApp' : isAndroid ? 'android' : 'ios'
}

/** 홈 화면 아이콘으로 연 상태 */
export const isOpenedAsApp = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** 안드로이드 브라우저가 설치할 준비가 되면 주는 이벤트. 표준 타입에 없다. */
type InstallPromptEvent = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let waiting: InstallPromptEvent | null = null

// 화면이 그려지기 전에 올 수 있어 파일을 읽을 때부터 기다린다.
addEventListener('beforeinstallprompt', (event) => {
  // 휴대폰에서는 브라우저가 띄우는 안내 대신 우리 안내를 쓴다.
  if (installPlatform(navigator)) event.preventDefault()
  waiting = event as InstallPromptEvent
})
// 브라우저 메뉴로 설치해도 온다.
addEventListener('appinstalled', markInstalled)

/** 브라우저의 설치 창을 연다. 열 수 없으면 null */
export async function openInstallPrompt(): Promise<'accepted' | 'dismissed' | null> {
  const event = waiting
  if (!event) return null
  // 한 이벤트로는 한 번만 열 수 있다.
  waiting = null
  await event.prompt()
  const { outcome } = await event.userChoice
  if (outcome === 'accepted') markInstalled()
  return outcome
}
