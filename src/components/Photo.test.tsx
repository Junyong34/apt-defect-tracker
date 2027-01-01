import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiContext, unavailableApi } from '../api/context'
import type { Api } from '../api/types'
import { Photo } from './Photo'

describe('Photo 지연 로딩', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('목록에서 이미지 요청이 실패하면 표시점을 숨기고 짧은 대체 문구를 보여준다', async () => {
    render(
      <ApiContext.Provider value={{ ...unavailableApi, photoUrl: async () => 'blob:unreadable' }}>
        <Photo compact photo={{ id: 'error', kind: 'near', mark: { x: 0.5, y: 0.5 } }} alt="목록 사진" />
      </ApiContext.Provider>,
    )
    fireEvent.error(await screen.findByRole('img', { name: '목록 사진' }))
    expect(screen.getByText('불러오기 실패')).toBeTruthy()
    expect(screen.getByRole('figure').querySelector('circle')).toBeNull()
  })

  it('isLazy가 켜져 있으면 화면에 들어오기 전에는 photoUrl을 요청하지 않는다', async () => {
    let trigger: ((isIntersecting: boolean) => void) | null = null
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        private cb: IntersectionObserverCallback
        constructor(cb: IntersectionObserverCallback) {
          this.cb = cb
          trigger = (isIntersecting) => this.cb([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    const photoUrl = vi.fn(async () => 'blob:mock-photo')
    const api: Api = { ...unavailableApi, photoUrl }

    render(
      <ApiContext.Provider value={api}>
        <Photo photo={{ id: 'p-lazy', kind: 'near', mark: null }} alt="지연 사진" isLazy />
      </ApiContext.Provider>,
    )

    expect(photoUrl).not.toHaveBeenCalled()

    await act(async () => {
      trigger?.(true)
    })

    expect(photoUrl).toHaveBeenCalledWith('p-lazy')
    expect(await screen.findByRole('img', { name: '지연 사진' })).toBeTruthy()
  })
})
