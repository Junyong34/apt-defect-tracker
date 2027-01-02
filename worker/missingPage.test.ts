import { expect, it } from 'vitest'
import { adminPage, RELOAD_SCRIPT } from './missingPage'

const request = new Request('https://apt.test/assets/AdminApp-old.js')
const assets = (body: string, type: string) => ({ fetch: async () => new Response(body, { headers: { 'Content-Type': type } }) })

it('있는 파일은 그대로 준다', async () => {
  const response = await adminPage(request, assets('화면', 'text/javascript'))
  expect(await response.text()).toBe('화면')
})

it('없어진 파일이면 index.html 대신 새로고침하는 코드를 주고 저장하지 않게 한다', async () => {
  const response = await adminPage(request, assets('<!DOCTYPE html>', 'text/html; charset=utf-8'))
  expect(response.status).toBe(200)
  expect(response.headers.get('Content-Type')).toContain('text/javascript')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.text()).toBe(RELOAD_SCRIPT)
})

it('1분 안에는 다시 새로고침하지 않는다', async () => {
  const run = (stored: string | null) => {
    let reloads = 0
    const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>
    const script = new AsyncFunction('sessionStorage', 'location', RELOAD_SCRIPT.replace('export {}', ''))
    const done = script({ getItem: () => stored, setItem: () => undefined }, { reload: () => (reloads += 1) })
    return Promise.race([done.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 10))]).then(() => reloads)
  }
  expect(await run(null)).toBe(1)
  expect(await run(String(Date.now() - 1000))).toBe(0)
  expect(await run(String(Date.now() - 61_000))).toBe(1)
})
