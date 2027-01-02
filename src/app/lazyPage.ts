import { lazy, type ComponentType } from 'react'

const RELOADED_KEY = 'apt-reloaded-for-update'

/**
 * 따로 나뉜 화면 파일을 불러온다. 다시 배포하면 예전 파일이 없어지므로, 열어 둔 화면에서 못 불러오면 한 번만 새로고침해 새 버전을 받는다.
 * 새로고침하고도 못 불러오면 오류 화면으로 넘긴다. 기록은 불러오기에 성공해야 지워지므로 새로고침이 되풀이되지 않는다.
 */
export async function loadPage<T>(load: () => Promise<T>, reload = () => location.reload()): Promise<T> {
  try {
    const page = await load()
    try {
      sessionStorage.removeItem(RELOADED_KEY)
    } catch {
      // 저장소를 막아 둔 브라우저에서도 화면은 열려야 한다.
    }
    return page
  } catch (error) {
    if (!canReload()) throw error
    reload()
    // 새로고침될 때까지 불러오는 중으로 둔다.
    return new Promise<never>(() => {})
  }
}

function canReload() {
  // 인터넷이 끊겼을 때 새로고침하면 브라우저의 오류 화면으로 바뀐다.
  if (!navigator.onLine) return false
  try {
    if (sessionStorage.getItem(RELOADED_KEY) !== null) return false
    sessionStorage.setItem(RELOADED_KEY, '1')
    return true
  } catch {
    // 새로고침했다는 기록을 남기지 못하면 끝없이 되풀이될 수 있다.
    return false
  }
}

export const lazyPage = (load: () => Promise<{ default: ComponentType }>) => lazy(() => loadPage(load))
