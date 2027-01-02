import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadPage } from './lazyPage'

const missing = new TypeError('Failed to fetch dynamically imported module')
const fail = () => Promise.reject(missing)
/** 새로고침을 기다리는 동안은 끝나지 않는다. */
const settle = (result: Promise<unknown>) =>
  Promise.race([result.then(() => '열림', () => '오류'), new Promise((resolve) => setTimeout(resolve, 20, '기다림'))])

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.restoreAllMocks())

it('파일이 없어졌으면 한 번만 새로고침하고, 그래도 없으면 오류를 넘긴다', async () => {
  const reload = vi.fn()
  expect(await settle(loadPage(fail, reload))).toBe('기다림')
  expect(reload).toHaveBeenCalledOnce()
  await expect(loadPage(fail, reload)).rejects.toBe(missing)
  expect(reload).toHaveBeenCalledOnce()
})

it('한 번 열리고 나면 다음 배포 때 다시 새로고침한다', async () => {
  const reload = vi.fn()
  await settle(loadPage(fail, reload))
  expect(await loadPage(async () => '화면', reload)).toBe('화면')
  await settle(loadPage(fail, reload))
  expect(reload).toHaveBeenCalledTimes(2)
})

it('인터넷이 끊겼으면 새로고침하지 않는다', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const reload = vi.fn()
  await expect(loadPage(fail, reload)).rejects.toBe(missing)
  expect(reload).not.toHaveBeenCalled()
})

it('저장소를 쓸 수 없으면 화면은 열고 새로고침은 하지 않는다', async () => {
  for (const method of ['getItem', 'setItem', 'removeItem'] as const)
    vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new DOMException('막힘', 'SecurityError') })
  const reload = vi.fn()
  expect(await loadPage(async () => '화면', reload)).toBe('화면')
  await expect(loadPage(fail, reload)).rejects.toBe(missing)
  expect(reload).not.toHaveBeenCalled()
})
