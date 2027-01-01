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

  it('overlapMode=cluster에서는 겹친 핀을 건수 배지로 묶고, 이 위치 확대로 풀어서 볼 수 있다', () => {
    observedWidth = 288
    const onPinClick = vi.fn()
    render(<FloorPlan plan={plan} mirrored={false} pins={pins} overlapMode="cluster" hasZoomControls onPinClick={onPinClick} label="우리 집 도면" />)

    // 1번은 단독 핀, 3·5번은 2건 클러스터 배지로 표시된다.
    expect(screen.getByRole('button', { name: '1번 현관 벽 긁힘, 미처리' })).toBeTruthy()
    const cluster = screen.getByRole('button', { name: '가까운 하자 2건 (3번, 5번)' })
    fireEvent.click(cluster)

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('3번 거실 벽 들뜸')).toBeTruthy()
    expect(within(dialog).getByText('5번 침실1 창 작동 불량')).toBeTruthy()

    // 이 위치 확대해서 보기를 누르면 확대되어 3번과 5번이 개별 핀으로 풀린다.
    fireEvent.click(within(dialog).getByRole('button', { name: '이 위치 확대해서 보기' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(/확대 225%/)).toBeTruthy()
    expect(screen.getByRole('button', { name: '3번 거실 벽 들뜸, 미처리' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '5번 침실1 창 작동 불량, 처리 중' })).toBeTruthy()

    // 원래 크기로 되돌리면 다시 묶인다.
    fireEvent.click(screen.getByRole('button', { name: '원래 크기' }))
    expect(screen.getByRole('button', { name: '가까운 하자 2건 (3번, 5번)' })).toBeTruthy()
  })

  it('overlapMode=spread에서는 겹친 핀을 분산 배치하고 원래 위치로 지시선을 그린다', () => {
    observedWidth = 288
    const { container } = render(<FloorPlan plan={plan} mirrored={false} pins={pins} overlapMode="spread" label="인쇄 도면" />)
    expect(container.querySelectorAll('line').length).toBeGreaterThanOrEqual(2)
  })

  it('임시 핀은 방향키로 미세 조정할 수 있고, 좌우 반전에서도 화면 방향대로 움직인다', () => {
    const onPick = vi.fn()
    render(<FloorPlan plan={plan} mirrored={false} draftPin={{ x: 0.5, y: 0.5 }} onPick={onPick} label="위치 고르기" />)

    const pin = screen.getByRole('button', { name: /선택한 하자 위치/ })
    fireEvent.keyDown(pin, { key: 'ArrowRight' })
    expect(onPick).toHaveBeenLastCalledWith({ x: 0.51, y: 0.5 })
    fireEvent.keyDown(pin, { key: 'ArrowDown', shiftKey: true })
    expect(onPick).toHaveBeenLastCalledWith({ x: 0.5, y: 0.53 })

    cleanup()
    onPick.mockClear()
    render(<FloorPlan plan={plan} mirrored draftPin={{ x: 0.5, y: 0.5 }} onPick={onPick} label="반전 위치 고르기" />)
    fireEvent.keyDown(screen.getByRole('button', { name: /선택한 하자 위치/ }), { key: 'ArrowRight' })
    expect(onPick).toHaveBeenLastCalledWith({ x: 0.49, y: 0.5 })
  })

  it('여러 사각형으로 이루어진 방은 하나의 그룹으로 묶이고 어느 영역을 눌러도 같은 방이 선택된다', () => {
    const multiPlan = {
      ...plan,
      rooms: [
        {
          name: '주방/식당',
          rects: [
            [448, 150, 642, 331] as [number, number, number, number],
            [423, 247, 447, 331] as [number, number, number, number],
          ],
        },
      ],
    }
    const onRoomClick = vi.fn()
    const { container } = render(<FloorPlan plan={multiPlan} mirrored={false} onRoomClick={onRoomClick} label="주방 선택 도면" />)
    const groups = container.querySelectorAll('g.floorplan-room')
    expect(groups).toHaveLength(1)
    const rects = groups[0].querySelectorAll('rect')
    expect(rects).toHaveLength(2)
    fireEvent.click(rects[1])
    expect(onRoomClick).toHaveBeenCalledWith('주방/식당')
  })
})
