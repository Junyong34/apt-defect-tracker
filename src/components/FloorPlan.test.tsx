import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { demoFloorplan } from '../demo/floorplans'
import { FloorPlan } from './FloorPlan'
import type { Pin } from './plan'

let observedWidth = 288

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb
      }
      observe() {
        this.cb([{ contentRect: { width: observedWidth } } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(cleanup)

const plan = demoFloorplan('74A')!
const pins: Pin[] = [
  { id: 'p-1', no: 1, status: 'open', at: { x: 0.1, y: 0.2 }, label: '1번 현관 벽 긁힘, 미처리', description: '현관 옆 긴 긁힘' },
  { id: 'p-3', no: 3, status: 'open', at: { x: 0.77, y: 0.85 }, label: '3번 거실 벽 들뜸, 미처리', description: '창가 벽지 들뜸' },
  { id: 'p-5', no: 5, status: 'doing', at: { x: 0.84, y: 0.81 }, label: '5번 침실1 창 작동 불량, 처리 중', description: '손잡이 뻑뻑함' },
]

describe('FloorPlan 겹침 핀 선택', () => {
  it('겹치지 않는 핀을 누르면 선택지 없이 바로 상세로 이동한다', () => {
    observedWidth = 288
    const onPinClick = vi.fn()
    render(<FloorPlan plan={plan} mirrored={false} pins={pins} onPinClick={onPinClick} label="우리 집 도면" />)

    fireEvent.click(screen.getByRole('button', { name: '1번 현관 벽 긁힘, 미처리' }))
    expect(onPinClick).toHaveBeenCalledWith('p-1')
    expect(screen.queryByText('가까운 하자 고르기')).toBeNull()
  })

  it('터치 영역이 겹치는 핀을 누르면 후보 선택지가 열리고 키보드·클릭으로 선택하거나 취소할 수 있다', () => {
    observedWidth = 288
    const onPinClick = vi.fn()
    render(<FloorPlan plan={plan} mirrored={false} pins={pins} onPinClick={onPinClick} label="우리 집 도면" />)

    const pin3 = screen.getByRole('button', { name: '3번 거실 벽 들뜸, 미처리' })
    fireEvent.keyDown(pin3, { key: 'Enter' })

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('가까운 하자 고르기')).toBeTruthy()
    expect(within(dialog).getByText('3번 거실 벽 들뜸')).toBeTruthy()
    expect(within(dialog).getByText('창가 벽지 들뜸')).toBeTruthy()
    expect(within(dialog).getByText('5번 침실1 창 작동 불량')).toBeTruthy()
    expect(onPinClick).not.toHaveBeenCalled()

    // 취소하면 선택 없이 닫힌다.
    fireEvent.click(within(dialog).getByRole('button', { name: /Close|닫기/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPinClick).not.toHaveBeenCalled()

    // 다시 열어 5번 후보를 고르면 p-5가 선택된다.
    fireEvent.click(pin3)
    fireEvent.click(screen.getByText('5번 침실1 창 작동 불량'))
    expect(onPinClick).toHaveBeenCalledWith('p-5')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('핀이 없을 때 방별 건수 배지를 표시하고 클릭·키보드로 방을 고를 수 있다', () => {
    const onRoomClick = vi.fn()
    render(<FloorPlan plan={plan} mirrored={false} pins={[]} roomCounts={{ 거실: 12, '주방/식당': 9 }} onRoomClick={onRoomClick} label="우리 집 도면" />)

    const kitchen = screen.getByRole('button', { name: '주방/식당 하자 9건 보기' })
    fireEvent.click(kitchen)
    expect(onRoomClick).toHaveBeenCalledWith('주방/식당')

    const living = screen.getByRole('button', { name: '거실 하자 12건 보기' })
    fireEvent.keyDown(living, { key: 'Enter' })
    expect(onRoomClick).toHaveBeenCalledWith('거실')
  })
})
