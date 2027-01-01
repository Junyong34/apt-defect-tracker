import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiContext, unavailableApi } from '../api/context'
import type { Api } from '../api/types'
import { Photo } from './Photo'

describe('Photo 지연 로딩', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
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
