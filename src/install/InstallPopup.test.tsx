import { ToastViewport } from '@astryxdesign/core/Toast'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InstallPopup } from './InstallPopup'
import { installPlatform } from './installState'

const agents = {
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  androidWebView: 'Mozilla/5.0 (Linux; Android 15; SM-S921N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iosWebView: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  kakao: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.1.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
}

it.each([
  ['android', 5, 'android'],
  ['samsung', 5, 'android'],
  ['androidWebView', 5, 'inApp'],
  ['ios', 5, 'ios'],
  ['iosWebView', 5, 'inApp'],
  ['kakao', 5, 'inApp'],
  ['mac', 0, null],
  ['mac', 5, 'ios'],
] as const)('%s (터치 %i) → %s', (agent, maxTouchPoints, expected) => {
  expect(installPlatform({ userAgent: agents[agent], maxTouchPoints })).toBe(expected)
})

describe('설치 안내', () => {
  let isApp = false
  beforeEach(() => {
    isApp = false
    localStorage.clear()
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: isApp && media.includes('standalone'), media, addEventListener() {}, removeEventListener() {} }))
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  const show = (agent: keyof typeof agents) => {
    cleanup()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agents[agent])
    render(
      <ToastViewport>
        <InstallPopup />
      </ToastViewport>,
    )
  }
  const popup = () => screen.queryByRole('region', { name: '앱 설치 안내' })
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const offer = (outcome: 'accepted' | 'dismissed') => {
    const prompt = vi.fn(async () => {})
    dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome }) }))
    return prompt
  }

  it('7일간 안 보기를 누르면 7일 뒤에 다시 나온다', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T00:00:00Z') })
    show('ios')
    press('7일간 안 보기')
    expect(popup()).toBeNull()
    vi.setSystemTime(new Date('2027-01-08T23:59:59Z'))
    show('ios')
    expect(popup()).toBeNull()
    vi.setSystemTime(new Date('2027-01-09T00:00:01Z'))
    show('ios')
    expect(popup()).toBeTruthy()
  })

  it('안드로이드에서 설치하면 다시 나오지 않는다', async () => {
    const prompt = offer('accepted')
    show('android')
    press('설치하기')
    await waitFor(() => expect(popup()).toBeNull())
    expect(prompt).toHaveBeenCalledOnce()
    show('android')
    expect(popup()).toBeNull()
  })

  it('안드로이드 설치 창에서 취소하면 이번에만 닫히고, 설치한 것으로 적지 않는다', async () => {
    offer('dismissed')
    show('android')
    press('설치하기')
    await waitFor(() => expect(popup()).toBeNull())
    show('android')
    expect(popup()).toBeTruthy()
  })

  it('설치 창을 열 수 없는 안드로이드 브라우저에서는 직접 하는 방법을 보여준다', async () => {
    show('android')
    press('설치하기')
    expect(await screen.findByText(/'앱 설치' 또는 '홈 화면에 추가'/)).toBeTruthy()
    press('이미 설치했어요')
    show('android')
    expect(popup()).toBeNull()
  })

  it('아이폰은 방법을 보여주고, 이미 설치했다고 하면 다시 나오지 않는다', async () => {
    show('ios')
    press('설치 방법 보기')
    expect(await screen.findByText(/'홈 화면에 추가'를 누릅니다/)).toBeTruthy()
    press('이미 설치했어요')
    expect(popup()).toBeNull()
    show('ios')
    expect(popup()).toBeNull()
  })

  it('브라우저 메뉴로 설치하거나 앱으로 열면 나오지 않는다', () => {
    show('android')
    act(() => void dispatchEvent(new Event('appinstalled')))
    expect(popup()).toBeNull()
    show('android')
    expect(popup()).toBeNull()
    localStorage.clear()
    isApp = true
    show('android')
    expect(popup()).toBeNull()
    isApp = false
    show('android')
    expect(popup()).toBeNull()
  })

  it('앱 안에서 연 화면은 다른 브라우저로 여는 방법을, PC는 아무것도 보여주지 않는다', async () => {
    show('kakao')
    press('여는 방법 보기')
    expect(await screen.findByRole('button', { name: '주소 복사' })).toBeTruthy()
    show('mac')
    expect(popup()).toBeNull()
  })
})
