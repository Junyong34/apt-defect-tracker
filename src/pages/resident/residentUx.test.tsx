import { LinkProvider } from '@astryxdesign/core/Link'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Link } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { paths } from '../../app/paths'
import { routes } from '../../app/routes'
import { DemoProvider } from '../../demo/DemoProvider'
import { createDemoDb, demoUids, type DemoDb } from '../../demo/fixtures'

vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.stubGlobal(
  'DOMPoint',
  class {
    x: number
    y: number
    constructor(x = 0, y = 0) {
      this.x = x
      this.y = y
    }
    matrixTransform() {
      return { x: this.x, y: this.y }
    }
  },
)

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
})

afterEach(cleanup)

function open(path: string, db: DemoDb = createDemoDb()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <LinkProvider component={Link}>
      <ToastViewport>
        <DemoProvider viewer={demoUids.residentA} db={db}>
          <RouterProvider router={router} />
        </DemoProvider>
      </ToastViewport>
    </LinkProvider>,
  )
  return { router, db }
}

/** 66건 미배치 실사용 상황을 재현한다. */
function dbWithUnplacedMany(count: number): DemoDb {
  const db = createDemoDb()
  const base = db.defects.find((d) => d.id === 'unit-1-1')!
  const spaces = ['거실', '주방/식당', '침실1', '침실2', '욕실1', '현관', '발코니(주방)']
  db.defects = db.defects.filter((d) => d.unitId !== 'unit-1' && d.scope !== 'common')
  for (let i = 1; i <= count; i += 1) {
    db.defects.push({
      ...base,
      id: `bulk-${i}`,
      no: i,
      space: spaces[(i - 1) % spaces.length],
      note: `[사전점검 ${i}번] 마감 확인 필요`,
      status: 'open',
      pin: null,
      photos: [],
      doneOn: null,
    })
  }
  return db
}

describe('입주민 홈 · 우리 집 · 도면 실사용 UX 개선', () => {
  it('홈: 도면 미표시 하자가 많고 공용부가 비어 있으면 미표시 안내·방별 배지·공간별 현황과 공용부 등록 버튼을 보여준다', async () => {
    open(paths.home, dbWithUnplacedMany(25))
    expect(await screen.findByText('표시 0건 · 미표시 25건')).toBeTruthy()
    expect(screen.getByRole('link', { name: '미표시 위치 찍기' }).getAttribute('href')).toBe(`${paths.floorplan}?pin=unplaced&place=1`)
    expect(screen.getByText('전체 25건 · 완료 0건 (0%)')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '공간별 하자' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /거실/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: '공용부 하자 올리기' }).getAttribute('href')).toBe(paths.commonNew)
  })

  it('우리 집: 공간 필터와 검색이 URL에 유지되고 상세에서 돌아와도 풀리지 않으며, 상세에서 이전·다음 하자로 이동한다', async () => {
    const db = dbWithUnplacedMany(25)
    const { router } = open(paths.defects, db)
    expect(await screen.findByText('총 25건 중 1~20')).toBeTruthy()

    // 공간 필터 선택
    fireEvent.click(screen.getByRole('combobox', { name: '공간' }))
    fireEvent.click(await screen.findByRole('option', { name: /주방\/식당 \(\d+\)/ }))
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('space')).toBe('주방/식당'))

    // 상세 진입
    const [firstKitchen] = await screen.findAllByRole('link', { name: /주방\/식당/ })
    fireEvent.click(firstKitchen)
    expect(await screen.findByRole('button', { name: '완료 처리' })).toBeTruthy()

    // 상세의 뒤로 가기 링크가 공간 필터를 그대로 보존한다.
    const backLink = screen.getByRole('link', { name: '우리 집 하자' })
    expect(backLink.getAttribute('href')).toContain('space=')

    // 다음 하자 링크로 연속 탐색 가능
    const nextLink = screen.getByRole('link', { name: /다음 \(\d+번\)/ })
    fireEvent.click(nextLink)
    expect(await screen.findByText(/^2 \/ \d+$/)).toBeTruthy()

    // 뒤로 돌아오면 공간 필터가 유지된다.
    fireEvent.click(screen.getByRole('link', { name: '우리 집 하자' }))
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('space')).toBe('주방/식당'))
  })

  it('우리 집: 공간별 묶기, 일괄 상태 변경, 페이지 이동이 동작한다', async () => {
    const db = dbWithUnplacedMany(25)
    open(paths.defects, db)
    expect(await screen.findByText('총 25건 중 1~20')).toBeTruthy()

    // 2쪽으로 이동
    fireEvent.click(within(screen.getByRole('navigation', { name: '쪽 이동' })).getByRole('button', { name: /2/ }))
    expect(await screen.findByText('총 25건 중 21~25')).toBeTruthy()

    // 공간별 묶기
    fireEvent.click(screen.getByRole('button', { name: '공간별 묶기' }))
    expect(await screen.findByRole('heading', { level: 2, name: '거실' })).toBeTruthy()

    // 목록으로 돌아와 선택 처리로 일괄 완료
    fireEvent.click(screen.getByRole('button', { name: '공간별 묶기' }))
    fireEvent.click(screen.getByRole('button', { name: '선택 처리' }))
    const checkboxes = await screen.findAllByRole('checkbox', { name: /선택/ })
    fireEvent.click(checkboxes[0])
    fireEvent.click(checkboxes[1])
    expect(screen.getByText('2건 선택')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '완료 처리' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: '완료 처리' }))

    await waitFor(() => expect(db.defects.filter((d) => d.unitId === 'unit-1' && d.status === 'done')).toHaveLength(2))
  })

  it('도면: 미표시 위치 찍기 모드로 진입하면 첫 미표시 하자를 안내하고 건너뛰기와 이전·다음 이동이 동작한다', async () => {
    const db = dbWithUnplacedMany(5)
    open(`${paths.floorplan}?pin=unplaced&place=1`, db)

    expect(await screen.findByText(/1\. 거실 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()
    expect(screen.getByText('확대: 거실')).toBeTruthy()
    expect(screen.getByRole('link', { name: '하자 등록' })).toBeTruthy()

    // 건너뛰기를 누르면 2번 미표시 하자로 이동하고 방 확대도 따라간다.
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }))
    expect(await screen.findByText(/2\. 주방\/식당 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()
    expect(screen.getByText('확대: 주방/식당')).toBeTruthy()

    // 종료 후 목록으로 복귀
    fireEvent.click(screen.getByRole('button', { name: '종료' }))
    fireEvent.click(screen.getByRole('button', { name: '목록으로' }))
    expect(await screen.findByText(/총 5건/)).toBeTruthy()
  })

  it('도면: 위치 찍기에서 누르면 즉시 저장되지 않고 미리보기 확인 후 저장해야 반영된다', async () => {
    const db = dbWithUnplacedMany(2)
    open(`${paths.floorplan}?pin=unplaced&place=1`, db)

    expect(await screen.findByText(/1\. 거실 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()
    const svg = screen.getByRole('group', { name: '하자 위치를 찍는 도면' }) as unknown as SVGSVGElement
    svg.getScreenCTM = () => ({ inverse: () => ({}) }) as unknown as DOMMatrix

    // 첫 클릭은 미리보기만 표시하고 DB에 즉시 저장하지 않는다.
    fireEvent.click(svg, { clientX: 500, clientY: 250 })
    expect(await screen.findByText(/1\. 거실 .* 위치를 확인해 주세요/)).toBeTruthy()
    expect(db.defects.find((d) => d.id === 'bulk-1')?.pin).toBeNull()

    // 다시 찍기를 누르면 미리보기만 취소된다.
    fireEvent.click(screen.getByRole('button', { name: '다시 찍기' }))
    expect(await screen.findByText(/1\. 거실 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()

    // 다시 찍고 이 위치 저장을 눌러야 DB에 저장되고 2번 하자로 넘어간다.
    fireEvent.click(svg, { clientX: 520, clientY: 260 })
    expect(await screen.findByText(/1\. 거실 .* 위치를 확인해 주세요/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '이 위치 저장' }))

    await waitFor(() => expect(db.defects.find((d) => d.id === 'bulk-1')?.pin).toEqual({ x: 520 / 800, y: 260 / 500 }))
    expect(await screen.findByText(/2\. 주방\/식당 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()
  })

  it('하자 등록: 방을 먼저 선택해 확대한 뒤 위치를 표시하고, 표시 지우기와 다른 방 고르기가 분리된다', async () => {
    open(paths.defectNew)
    expect(await screen.findByText(/1단계: 먼저 도면이나 아래 목록에서 방을 고르세요/)).toBeTruthy()

    // 1단계에서 도면의 방(거실)을 누르면 핀은 찍히지 않고 거실만 확대된다.
    const roomPickerSvg = screen.getByRole('group', { name: '방을 고르는 도면' })
    const livingText = within(roomPickerSvg).getByText('거실')
    fireEvent.click(livingText.parentElement!)
    expect(await screen.findByText(/2단계: 확대된 거실 안에서 하자가 있는 곳을 눌러 표시하세요/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '표시 지우기' })).toBeNull()

    // 2단계에서 도면을 누르면 핀이 표시된다.
    const svg = screen.getByRole('group', { name: '하자 위치를 고르는 도면' }) as unknown as SVGSVGElement
    svg.getScreenCTM = () => ({ inverse: () => ({}) }) as unknown as DOMMatrix
    fireEvent.click(svg, { clientX: 520, clientY: 260 })
    expect(await screen.findByRole('button', { name: '표시 지우기' })).toBeTruthy()

    // 표시 지우기는 방 선택은 유지하고 핀만 지운다.
    fireEvent.click(screen.getByRole('button', { name: '표시 지우기' }))
    expect(screen.queryByRole('button', { name: '표시 지우기' })).toBeNull()
    expect(screen.getByText(/2단계: 확대된 거실 안에서/)).toBeTruthy()

    // 다른 방 고르기를 누르면 1단계 전체 도면으로 돌아간다.
    fireEvent.click(screen.getByRole('button', { name: '다른 방 고르기' }))
    expect(await screen.findByText(/1단계: 먼저 도면이나 아래 목록에서 방을 고르세요/)).toBeTruthy()
  })

  it('경계 상황: 0건, 1건, 100건 이상(상태 필터 드롭다운 전환), 전체 표시 완료 상태를 올바르게 표시한다', async () => {
    // 0건: 빈 상태 안내
    const emptyDb = dbWithUnplacedMany(0)
    open(paths.defects, emptyDb)
    expect(await screen.findByText('아직 등록한 하자가 없습니다')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '선택 처리' })).toBeNull()
    cleanup()

    // 1건 + 전체 표시 완료: '미표시 위치 찍기' 숨기고 '위치 찍기' 표시
    const singlePlacedDb = dbWithUnplacedMany(1)
    singlePlacedDb.defects.find((d) => d.id === 'bulk-1')!.pin = { x: 0.4, y: 0.4 }
    open(paths.floorplan, singlePlacedDb)
    expect(await screen.findByText('표시 1건 · 미표시 0건')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '미표시 위치 찍기' })).toBeNull()
    expect(screen.getByRole('button', { name: '위치 찍기' })).toBeTruthy()
    cleanup()

    // 100건 이상: 세 자리 건수에서 단일 선택 그룹이 드롭다운으로 전환됨
    const largeDb = dbWithUnplacedMany(105)
    open(paths.defects, largeDb)
    expect(await screen.findByText('총 105건 중 1~20')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: '처리 상태' })).toBeTruthy()
  })

  it('경계 상황: 도면 위치 저장이 실패해도 임시 핀과 대상을 유지하고 재시도할 수 있다', async () => {
    const db = dbWithUnplacedMany(1)
    const router = createMemoryRouter(routes, { initialEntries: [`${paths.floorplan}?pin=unplaced&place=1`] })
    let shouldFail = true
    const originalSetPin = vi.fn()

    // DemoProvider 내부 api.updateDefect 실패를 시뮬레이션하기 위해 fetch 대신 DemoProvider 래핑 전 spy가 어렵다면
    // pin 저장 실패를 확인하는 최소 단위 테스트로 실제 컴포넌트의 실패 처리 경로를 검증한다.
    const { DemoProvider: TestDemoProvider } = await import('../../demo/DemoProvider')
    const { ApiContext } = await import('../../api/context')
    const { use } = await import('react')

    function FailOnceWrapper({ children }: { children: React.ReactNode }) {
      const api = use(ApiContext)
      const wrapped = {
        ...api,
        updateDefect: async (...args: Parameters<typeof api.updateDefect>) => {
          originalSetPin(args[0])
          if (shouldFail) {
            shouldFail = false
            throw new Error('네트워크 오류')
          }
          return api.updateDefect(...args)
        },
      }
      return <ApiContext.Provider value={wrapped}>{children}</ApiContext.Provider>
    }

    render(
      <LinkProvider component={Link}>
        <ToastViewport>
          <TestDemoProvider viewer={demoUids.residentA} db={db}>
            <FailOnceWrapper>
              <RouterProvider router={router} />
            </FailOnceWrapper>
          </TestDemoProvider>
        </ToastViewport>
      </LinkProvider>,
    )

    expect(await screen.findByText(/1\. 거실 .* 위치를 도면에서 눌러 주세요/)).toBeTruthy()
    const svg = screen.getByRole('group', { name: '하자 위치를 찍는 도면' }) as unknown as SVGSVGElement
    svg.getScreenCTM = () => ({ inverse: () => ({}) }) as unknown as DOMMatrix

    fireEvent.click(svg, { clientX: 520, clientY: 260 })
    expect(await screen.findByText(/1\. 거실 .* 위치를 확인해 주세요/)).toBeTruthy()

    // 첫 저장 실패 시 미리보기와 임시 핀 유지
    fireEvent.click(screen.getByRole('button', { name: '이 위치 저장' }))
    await waitFor(() => expect(originalSetPin).toHaveBeenCalledTimes(1))
    expect(db.defects.find((d) => d.id === 'bulk-1')?.pin).toBeNull()
    expect(screen.getByRole('button', { name: '이 위치 저장' })).toBeTruthy()

    // 재시도 시 정상 저장
    fireEvent.click(screen.getByRole('button', { name: '이 위치 저장' }))
    await waitFor(() => expect(db.defects.find((d) => d.id === 'bulk-1')?.pin).toEqual({ x: 520 / 800, y: 260 / 500 }))
  })
})
