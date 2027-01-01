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
    expect(await screen.findByText('도면에 표시하지 않은 하자가 25건 있습니다')).toBeTruthy()
    expect(screen.getByRole('link', { name: '도면에서 위치 찍기' }).getAttribute('href')).toBe(`${paths.floorplan}?pin=unplaced&place=1`)
    expect(screen.getByText('전체 25건 · 완료 0건 (0%)')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '공간별 우리 집 하자' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /거실 하자 \d+건 보기/ })).toBeTruthy()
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
})
