import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Link } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LinkProvider } from '@astryxdesign/core/Link'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { DemoProvider } from '../demo/DemoProvider'
import { createDemoDb, demoUids, type DemoDb } from '../demo/fixtures'
import { paths } from './paths'
import { routes } from './routes'

vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
afterEach(cleanup)

function open(path: string, viewer: string | null, db: DemoDb = createDemoDb()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const { container } = render(
    <LinkProvider component={Link}>
      <ToastViewport>
        <DemoProvider viewer={viewer} db={db}>
          <RouterProvider router={router} />
        </DemoProvider>
      </ToastViewport>
    </LinkProvider>,
  )
  return { router, container }
}
const title = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name }, { timeout: 5000 })

const residentPaths = [
  paths.home, paths.defects, paths.defectNew, paths.defect('unit-1-1'), paths.defectEdit('unit-1-1'), paths.floorplan, paths.common,
  paths.commonNew, paths.commonMine, paths.commonType, paths.commonTypeNew, paths.commonDefect('type-74A-1'), paths.commonDefect('common-2'), paths.commonEdit('common-2'), paths.report, paths.me,
]
const adminPaths = [
  paths.admin, paths.adminMembers, paths.adminCommon, paths.adminCommonDefect('common-4'), paths.adminDefects, paths.adminDefect('unit-1-1'),
  paths.adminUnits, paths.adminFloorplans, paths.adminReports, paths.adminLogs, '/admin/unknown',
]

describe('권한이 없는 사람은 자기 자리로 돌아간다', () => {
  const db = createDemoDb()
  db.members.push({ ...db.members[0], uid: 'u-unverified', emailVerified: false })
  const homes = [
    ['로그아웃', null, paths.login],
    ['이메일 미인증', 'u-unverified', paths.verifyEmail],
    ['승인 대기', demoUids.pending, paths.pending],
    ['반려', demoUids.rejected, paths.pending],
    ['정지', demoUids.suspended, paths.pending],
  ] as const
  for (const [who, uid, home] of homes) {
    it.each([...residentPaths, ...adminPaths])(`${who} → %s`, async (path) => {
      const { router } = open(path, uid, db)
      await waitFor(() => expect(router.state.location.pathname).toBe(home))
    })
  }
})

it.each(adminPaths)('입주민이 %s을(를) 열면 없는 주소와 같은 화면이 나온다', async (path) => {
  const { container } = open(path, demoUids.residentA)
  await title('페이지를 찾을 수 없습니다')
  const shown = container.innerHTML
  cleanup()
  const missing = open('/no-such-page', demoUids.residentA)
  await title('페이지를 찾을 수 없습니다')
  expect(missing.container.innerHTML).toBe(shown)
})

it.each([paths.defect('unit-2-1'), paths.defectEdit('unit-2-1'), paths.commonDefect('common-5'), paths.commonEdit('common-5'), paths.commonDefect('type-59A-1'), paths.commonDefect('type-74A-4'), paths.commonEdit('type-74A-1'), paths.defect('nope')])(
  '남의 글 %s은(는) 내용 없이 없는 글로 보인다',
  async (path) => {
    open(path, demoUids.residentA)
    expect(await screen.findByRole('heading', { name: /없는 글입니다|찾을 수 없습니다/ }, { timeout: 4000 })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/소파 자리|외벽 타일|마루가 찍혀|손잡이가 끝까지|다른 집도/)
  },
)

it('승인된 사람은 화면을 볼 수 있다', async () => {
  open(paths.home, demoUids.residentA)
  expect(await title('101동 1203호')).toBeTruthy()
  cleanup()
  open(paths.adminMembers, demoUids.admin)
  expect(await title(/회원/)).toBeTruthy()
})

it.each([paths.defect('unit-1-1'), paths.defects, paths.report])('%s: 설명에 넣은 태그를 글자로만 보여준다', async (path) => {
  const attack = '<img src=x onerror=alert(1)><script>alert(1)</script>'
  const db = createDemoDb()
  db.defects.find((d) => d.id === 'unit-1-1')!.note = attack
  open(path, demoUids.residentA, db)
  expect((await screen.findAllByText(attack, { exact: false }, { timeout: 5000 })).length).toBeGreaterThan(0)
  expect(document.querySelector('script, img[src="x"], [onerror]')).toBeNull()
})

describe('하자 등록 단계', () => {
  const next = () => fireEvent.click(screen.getByRole('button', { name: '다음' }))
  const step = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name }, { timeout: 4000 })
  const start = async (path: string, db = createDemoDb()) => {
    const { router } = open(paths.defects, demoUids.residentA, db)
    await title('우리 집 하자')
    void router.navigate(path)
    await step('어디에 있는 하자인가요?')
    return { router, db }
  }

  it('뒤로 가면 이전 단계가 나오고, 다시 앞으로 가도 쓴 내용이 남는다', async () => {
    const { router } = await start(paths.defectEdit('unit-1-1'))
    next()
    await step('어떤 하자인가요?')
    fireEvent.change(screen.getByRole('textbox', { name: /설명/ }), { target: { value: '새로 쓴 설명' } })
    void router.navigate(-1)
    await step('어디에 있는 하자인가요?')
    next()
    await step('어떤 하자인가요?')
    expect(screen.getByDisplayValue('새로 쓴 설명')).toBeTruthy()
    void router.navigate(-2)
    expect(await title('우리 집 하자')).toBeTruthy()
  })

  it('등록한 뒤에는 앞뒤로 가도 폼이 다시 나오지 않아 두 번 등록되지 않는다', async () => {
    const db = createDemoDb()
    const before = db.defects.length
    const { router } = await start(`${paths.commonTypeNew}?from=unit-1-1`, db)
    for (const name of ['어떤 하자인가요?', '하자 사진을 골라 주세요', '현관 벽 긁힘']) {
      next()
      await step(name)
    }
    fireEvent.click(screen.getByRole('button', { name: '승인 요청하기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.commonMine))
    expect(db.defects).toHaveLength(before + 1)
    await router.navigate(1)
    expect(router.state.location.pathname).toBe(paths.commonMine)
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.commonType))
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.defects))
  })
})
