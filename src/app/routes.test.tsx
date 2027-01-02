import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Link, matchPath, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinkProvider } from '@astryxdesign/core/Link'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { DemoProvider } from '../demo/DemoProvider'
import { createDemoDb, demoUids, type DemoDb } from '../demo/fixtures'
import { adminGuides } from '../help/adminGuides'
import { guides, type GuideEntry } from '../help/guides'
import { adminRoutes } from './adminRoutes'
import { paths } from './paths'
import { routes } from './routes'

vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
// jsdom에는 대화상자를 여닫는 기능이 없다.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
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
  paths.home, paths.defects, paths.defectNew, paths.defectPhotos, paths.defectPhotosNew, paths.defectsDeleted, paths.defect('unit-1-1'), paths.defectEdit('unit-1-1'), paths.floorplan, paths.common,
  paths.commonNew, paths.commonMine, paths.commonType, paths.commonTypeNew, paths.commonDefect('type-74A-1'), paths.commonDefect('common-2'), paths.commonEdit('common-2'), paths.report, paths.contacts, paths.moveInGuide, paths.me,
]
const superPaths = [paths.adminStats, paths.adminDefects, paths.adminDefect('unit-1-1'), paths.adminFloorplans, paths.adminReports, paths.adminLogs]
const adminPaths = [paths.admin, paths.adminMembers, paths.adminCommon, paths.adminCommonDefect('common-4'), paths.adminUnits, paths.adminContacts, '/admin/unknown', ...superPaths]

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

it.each(superPaths)('관리자가 최고 관리자 화면 %s을(를) 열면 없는 주소로 보인다', async (path) => {
  open(path, demoUids.admin)
  expect(await title('페이지를 찾을 수 없습니다')).toBeTruthy()
  expect(document.body.textContent).not.toMatch(/1203호|긁힘/)
})

it('승인된 사람은 화면을 볼 수 있다', async () => {
  open(paths.home, demoUids.residentA)
  expect(await title('101동 1203호')).toBeTruthy()
  cleanup()
  open(paths.adminMembers, demoUids.admin)
  expect(await title(/회원/)).toBeTruthy()
})

describe('권한에 따라 표시하는 작업', () => {
  it('입주민 메뉴의 관리자 화면 링크는 관리자에게만 보인다', async () => {
    open(paths.home, demoUids.residentA)
    await title('101동 1203호')
    expect(screen.queryByRole('link', { name: '관리자 화면 보기' })).toBeNull()
    cleanup()
    open(paths.home, demoUids.admin)
    const link = await screen.findByRole('link', { name: '관리자 화면 보기' })
    expect(link.getAttribute('href')).toBe(paths.admin)
    expect(link.getAttribute('data-variant')).toBe('permission')
  })

  it('우리 집 하자에서는 수정과 상태 변경을 구분해 강조한다', async () => {
    open(paths.defect('unit-1-1'), demoUids.residentA)
    const edit = await screen.findByRole('link', { name: '수정' })
    expect(edit.getAttribute('data-variant')).toBe('ghost')
    const group = screen.getByRole('group', { name: '처리 상태' })
    const pressed = () => within(screen.getByRole('group', { name: '처리 상태' })).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)
    expect(pressed()).toEqual(['미처리'])
    fireEvent.click(within(group).getByRole('button', { name: '처리 중' }))
    await waitFor(() => expect(pressed()).toEqual(['처리 중']))

    // 완료는 사진을 붙일 수 있게 먼저 묻고, 완료를 되돌릴 때는 완료일이 지워지므로 먼저 묻는다.
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(pressed()).toEqual(['처리 중'])
    fireEvent.click(await screen.findByRole('button', { name: '완료 처리' }))
    await waitFor(() => expect(pressed()).toEqual(['완료']))
    fireEvent.click(screen.getByRole('button', { name: '미처리' }))
    expect(await screen.findByText(/완료일이 지워집니다/)).toBeTruthy()
    expect(pressed()).toEqual(['완료'])
    fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))
    await waitFor(() => expect(pressed()).toEqual(['미처리']))
  })

  it('삭제는 더보기 안에 있고 확인을 거친다', async () => {
    open(paths.defect('unit-1-1'), demoUids.residentA)
    const more = await screen.findByRole('button', { name: '더보기' })
    expect(screen.queryByRole('menuitem', { name: '삭제' })).toBeNull()
    fireEvent.click(more)
    fireEvent.click(await screen.findByRole('menuitem', { name: '삭제' }))
    expect(await screen.findByText('이 글을 지울까요?')).toBeTruthy()
  })

  it('사진을 누르면 크게 열리고 좌우 버튼으로 넘긴다', async () => {
    open(paths.defect('unit-1-1'), demoUids.residentA)
    fireEvent.click(await screen.findByRole('button', { name: '멀리서 찍은 사진 크게 보기' }))
    const viewer = await screen.findByRole('dialog', { name: /멀리서 찍은 사진/ })
    fireEvent.click(within(viewer).getByRole('button', { name: /Next|다음/ }))
    expect(await screen.findByRole('dialog', { name: /가까이 찍은 사진/ })).toBeTruthy()
  })

  it('목록에서 상세로 가면 글을 불러온 뒤 제목으로 초점이 간다', async () => {
    const { router } = open(paths.defects, demoUids.residentA)
    await title('우리 집 하자')
    await router.navigate(paths.defect('unit-1-1'))
    const heading = await title(/현관 벽 긁힘/)
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('같은 타입의 이웃 글에는 수정 대신 우리 집 표시와 취소가 나온다', async () => {
    open(paths.commonDefect('type-74A-1'), demoUids.residentA)
    const mark = await screen.findByRole('button', { name: '우리 집도 있어요' })
    expect(screen.queryByRole('link', { name: '수정' })).toBeNull()
    expect(mark.getAttribute('data-variant')).toBe('primary')
    fireEvent.click(mark)
    const undo = await screen.findByRole('button', { name: '우리 집도 있어요 취소' })
    expect(undo.getAttribute('data-variant')).toBe('soft')
  })

  it('최고 관리자가 세대 하자를 조회할 때는 수정과 상태 변경을 표시하지 않는다', async () => {
    open(paths.adminDefect('unit-1-1'), demoUids.superAdmin)
    await title(/현관 벽 긁힘/)
    expect(screen.queryByRole('link', { name: '수정' })).toBeNull()
    expect(screen.queryByRole('button', { name: '완료 처리' })).toBeNull()
    expect(screen.queryByRole('group', { name: '처리 상태' })).toBeNull()
  })

  it('관리자가 공개된 시설 하자를 조회하면 상태 변경을 강조한다', async () => {
    open(paths.adminCommonDefect('common-2'), demoUids.admin)
    await title(/엘리베이터 문 긁힘/)
    expect(screen.getByRole('button', { name: '처리 중으로' }).getAttribute('data-variant')).toBe('permission')
    expect(screen.getByRole('button', { name: '완료 처리' }).getAttribute('data-variant')).toBe('permission-primary')
  })
})

describe('휴대폰의 관리자 화면은 표 대신 목록에 작업 버튼을 보여준다', () => {
  const wide = window.matchMedia
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener() {}, removeEventListener() {} }))
  })
  afterEach(() => {
    vi.stubGlobal('matchMedia', wide)
  })

  it('회원 승인 대기에서 승인 확인 창을 연다', async () => {
    open(paths.adminMembers, demoUids.admin)
    await title('회원')
    const approve = (await screen.findAllByRole('button', { name: '승인' }))[0]
    expect(screen.queryByRole('table')).toBeNull()
    expect(approve.closest('li')).toBeTruthy()
    fireEvent.click(approve)
    expect(await screen.findByText(/님을 승인할까요/)).toBeTruthy()
  })

  it('동·호수에서 평면 바꾸기 창을 연다', async () => {
    open(paths.adminUnits, demoUids.admin)
    await title('동·호수')
    const change = (await screen.findAllByRole('button', { name: '바꾸기' }))[0]
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(change)
    expect(await screen.findByRole('heading', { name: /평면$/ })).toBeTruthy()
  })

  it('세대 하자와 변경 기록도 잘리는 표 대신 목록으로 나온다', async () => {
    open(paths.adminDefects, demoUids.superAdmin)
    await title('세대 하자')
    const row = await screen.findByRole('link', { name: /발코니\(주방\) 천장 누수/ })
    expect(row.getAttribute('href')).toMatch(/^\/admin\/defects\/unit-/)
    expect(screen.queryByRole('table')).toBeNull()
    cleanup()
    open(paths.adminLogs, demoUids.superAdmin)
    await title('변경 기록')
    expect(await screen.findByText(/^사유: 이사 여부/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('관리자 홈의 공종은 많은 것만 보이고 나머지는 눌러서 펼친다', async () => {
    open(paths.admin, demoUids.superAdmin)
    await title('관리자 홈')
    const more = await screen.findByRole('button', { name: /나머지 \d+개 공종 보기/ })
    const shown = screen.getAllByRole('progressbar').length
    fireEvent.click(more)
    expect(screen.getAllByRole('progressbar').length).toBeGreaterThan(shown)
    expect(screen.getByRole('button', { name: '접기' })).toBeTruthy()
  })
})

it('리포트는 사진이 더 있는 하자에만 남은 장수를 적고, 완료 사진은 세지 않는다', async () => {
  open(paths.report, demoUids.residentA)
  expect(await screen.findAllByText(/더 있음/)).toHaveLength(1)
  expect(screen.getByText('사진 2장 더 있음')).toBeTruthy()
})

it('한 세대 리포트의 첫 장에는 손으로 적을 접수 칸이 있고, 출력일은 어디에도 없다', async () => {
  open(paths.report, demoUids.residentA)
  const fields = within(await screen.findByRole('table', { name: '접수 정보' }, { timeout: 5000 }))
  expect(fields.getByRole('cell', { name: '루시안트' })).toBeTruthy()
  for (const name of ['고객명', '연락처', '접수일']) expect(fields.getByRole('rowheader', { name }).nextElementSibling?.textContent).toBe('')
  expect(fields.getByRole('cell', { name: /키불출.*미입주/ })).toBeTruthy()
  expect(screen.queryByText(/출력일/)).toBeNull()
})

it('리포트의 상태 선택은 인쇄되지 않고, 맞는 하자가 없어도 남아서 되돌릴 수 있다', async () => {
  open(paths.report, demoUids.residentA)
  const filter = await screen.findByRole('radiogroup', { name: '처리 상태' }, { timeout: 5000 })
  expect(filter.closest('.no-print')).toBeTruthy()
  for (const name of ['미처리', '처리 중', '완료', '전체']) {
    fireEvent.click(screen.getByRole('radio', { name }))
    expect(screen.getByRole('radio', { name }).getAttribute('aria-checked')).toBe('true')
  }
  expect(document.querySelector('.report-sheet')).toBeTruthy()
})

it('여러 세대를 묶은 리포트에는 접수 칸이 없다', async () => {
  open(paths.adminReports, demoUids.superAdmin)
  expect(await screen.findByText('루시안트 전체 세대', {}, { timeout: 5000 })).toBeTruthy()
  expect(screen.queryByRole('table', { name: '접수 정보' })).toBeNull()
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

describe('사진과 도면이 아직 없을 때', () => {
  const step = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name }, { timeout: 4000 })
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('도면이 없는 타입도 공간을 목록에서 골라, 사진 없이 등록한다', async () => {
    const db = createDemoDb()
    const { router } = open(paths.defectNew, demoUids.otherType, db)
    await step('어디에 있는 하자인가요?')
    expect(screen.queryByRole('group', { name: /도면/ })).toBeNull()
    press('다음')
    expect(await screen.findByText('공간을 골라 주세요.')).toBeTruthy()
    fireEvent.click(screen.getByRole('combobox', { name: /공간/ }))
    fireEvent.click(await screen.findByRole('option', { name: '팬트리' }))
    press('다음')
    await step('어떤 하자인가요?')
    press('벽')
    press('균열')
    press('다음')
    await step(/사진/)
    press('다음')
    await step('팬트리 벽 균열')
    press('등록하기')
    await waitFor(() => expect(db.defects.at(-1)).toMatchObject({ space: '팬트리', unitId: 'unit-5', photos: [], pin: null }))
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.defect(db.defects.at(-1)!.id)))
    expect(await screen.findByText('사진이 없습니다.')).toBeTruthy()
  })
})

describe('공용부에 올릴 하자 고르기', () => {
  const step = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name }, { timeout: 4000 })
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const facility = () => screen.getByRole<HTMLInputElement>('radio', { name: /아파트 시설/ })
  const inside = () => screen.getByRole<HTMLInputElement>('radio', { name: /집 안/ })
  const pickSpace = async (name: string) => {
    fireEvent.click(screen.getByRole('combobox', { name: /공간/ }))
    fireEvent.click(await screen.findByRole('option', { name }))
  }
  const finish = async (heading: string) => {
    press('다음')
    await step(/사진/)
    press('다음')
    await step(heading)
    press('승인 요청하기')
  }

  it('시설 탭에서 열면 고르기 전에는 넘어가지 않고, 고른 대로 올라간다', async () => {
    const db = createDemoDb()
    const { router } = open(paths.commonNew, demoUids.residentA, db)
    await step('어디에 있는 하자인가요?')
    expect([facility().checked, inside().checked]).toEqual([false, false])
    expect(screen.queryByRole('button', { name: '주차장' })).toBeNull()
    press('다음')
    expect(await screen.findByText('어디에 있는 하자인지 골라 주세요.')).toBeTruthy()

    fireEvent.click(inside())
    await pickSpace('현관')
    press('다음')
    await step('어떤 하자인가요?')
    press('벽')
    press('균열')
    await finish('현관 벽 균열')
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.commonMine))
    expect(db.defects.at(-1)).toMatchObject({ scope: 'type', space: '현관' })
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.commonType))
  })

  it('타입 탭에서 열면 집 안이 골라져 있고, 뒤로 가서 시설로 바꾸면 집 안 위치는 지우고 내용은 남긴다', async () => {
    const db = createDemoDb()
    const { router } = open(paths.commonTypeNew, demoUids.residentA, db)
    await step('어디에 있는 하자인가요?')
    expect(inside().checked).toBe(true)
    await pickSpace('현관')
    press('다음')
    await step('어떤 하자인가요?')
    press('벽')
    press('균열')
    press('이전')
    await step('어디에 있는 하자인가요?')
    fireEvent.click(facility())
    press('다음')
    expect(await screen.findByText('장소를 골라 주세요.')).toBeTruthy()
    press('주차장')
    press('다음')
    await step('어떤 하자인가요?')
    await finish('주차장 벽 균열')
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.commonMine))
    expect(db.defects.at(-1)).toMatchObject({ scope: 'common', space: '주차장', pin: null })
  })

  it('우리 집 하자를 옮겨 온 글은 모두에게 공개되는 시설 글로 바꿀 수 없다', async () => {
    open(`${paths.commonTypeNew}?from=unit-1-1`, demoUids.residentA)
    await step('어디에 있는 하자인가요?')
    expect(screen.queryByRole('radio')).toBeNull()
  })
})

describe('연락처', () => {
  it('홈에는 두 곳만 나오고, 전체 보기에서 증상으로 찾아 전화를 건다', async () => {
    const { router } = open(paths.home, demoUids.residentA)
    const main = within(await screen.findByRole('region', { name: '주요 연락처' }, { timeout: 5000 }))
    expect(main.getAllByRole('link', { name: /전화 걸기/ }).map((link) => link.getAttribute('href'))).toEqual(['tel:16705662', 'tel:0325550747'])
    fireEvent.click(main.getByRole('link', { name: '주요 연락처 전체 보기' }))
    await title('연락처')
    expect(router.state.location.pathname).toBe(paths.contacts)
    expect(screen.getAllByRole('link', { name: /전화 걸기/ })).toHaveLength(6)

    const search = screen.getByRole('searchbox', { name: '연락처 검색' })
    fireEvent.change(search, { target: { value: '소음' } })
    expect(screen.getAllByRole('link', { name: /전화 걸기/ }).map((link) => link.getAttribute('href'))).toEqual(['tel:0267463424'])
    fireEvent.change(search, { target: { value: '없는말' } })
    await screen.findByText('맞는 연락처가 없습니다')
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }))
    expect(screen.getAllByRole('link', { name: /전화 걸기/ })).toHaveLength(6)
  })

  it('관리자가 추가하고 지우면 입주민 화면에 바로 나온다', async () => {
    const db = createDemoDb()
    open(paths.adminContacts, demoUids.admin, db)
    await title('연락처')
    fireEvent.click(await screen.findByRole('button', { name: '연락처 추가' }))
    fireEvent.change(await screen.findByRole('textbox', { name: /^이름/ }), { target: { value: '정수기' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('전화번호는 숫자와 하이픈(-)으로 적어 주세요.')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /^전화번호/ }), { target: { value: '1588-0000' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(db.contacts.at(-1)).toMatchObject({ name: '정수기', phone: '1588-0000', category: 'AS 콜센터' }))

    fireEvent.click(await screen.findByRole('button', { name: '하자센터 수정' }))
    fireEvent.click(await screen.findByRole('button', { name: '삭제' }))
    expect(db.contacts.some((c) => c.name === '하자센터')).toBe(true)
    fireEvent.click(await screen.findByRole('button', { name: '삭제하기' }))
    await waitFor(() => expect(db.contacts.some((c) => c.name === '하자센터')).toBe(false))
    cleanup()
    open(paths.contacts, demoUids.residentA, db)
    expect(await screen.findByRole('link', { name: '정수기 1588-0000 전화 걸기' }, { timeout: 5000 })).toBeTruthy()
    expect(screen.queryByText('하자센터')).toBeNull()
  })
})

describe('입주안내문', () => {
  it('홈에서 들어가 찾으면 맞는 줄과 출처가 나오고, 경고는 늘 보인다', async () => {
    const { router } = open(paths.home, demoUids.residentA)
    fireEvent.click(await screen.findByRole('link', { name: '입주안내문 찾아보기' }, { timeout: 5000 }))
    await title('입주안내문')
    expect(router.state.location.pathname).toBe(paths.moveInGuide)
    expect(screen.getByText('최신 내용이 아닐 수 있습니다')).toBeTruthy()

    const search = screen.getByRole('searchbox', { name: '입주안내문 검색' })
    fireEvent.change(search, { target: { value: '사다리차' } })
    const results = within(screen.getByRole('region', { name: '검색 결과' }))
    expect(results.getByText('1~3층은 사다리차를 쓸 수 없습니다.')).toBeTruthy()
    expect(results.getByText('출처: 입주안내문 5쪽')).toBeTruthy()
    expect(screen.getByText('최신 내용이 아닐 수 있습니다')).toBeTruthy()

    fireEvent.change(search, { target: { value: '도시가스' } })
    expect(screen.queryByText('설치비용은 입주자가 냅니다.')).toBeNull()
    expect(screen.getByRole('link', { name: '02-000-1234 전화 걸기' }).getAttribute('href')).toBe('tel:020001234')
    fireEvent.click(screen.getByRole('button', { name: '도시가스 연결' }))
    expect(screen.getByText('설치비용은 입주자가 냅니다.')).toBeTruthy()

    fireEvent.change(search, { target: { value: '준비물' } })
    expect(screen.getByRole('button', { name: '구비서류' }).getAttribute('aria-expanded')).toBe('true')

    // 우리가 덧붙인 글을 안내문의 내용처럼 보이지 않게 한다.
    fireEvent.change(search, { target: { value: '소파' } })
    expect(screen.getByText('입주안내문에 없는 내용으로, 이 사이트에서 덧붙인 안내입니다.')).toBeTruthy()
    expect(screen.queryByText(/^출처: 입주안내문/)).toBeNull()

    fireEvent.change(search, { target: { value: '없는말' } })
    await screen.findByText('안내문에 없는 말입니다')
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }))
    expect(screen.getByRole('region', { name: '입주 준비' })).toBeTruthy()
  })

  it('펼치면 일정과 설명을 구분하고 날짜, 운영시간, 점심시간을 나눠 표시한다', async () => {
    const db = createDemoDb()
    db.moveInGuide[0].body = [
      '예약 창구 | 2030.04.01.(월) 08:00~17:00. 점심시간 12:00~13:00',
      '장소 | 안내실',
      '신분증을 가져오세요.',
      '방문 전에 예약해 주세요.',
    ].join('\n')
    open(paths.moveInGuide, demoUids.residentA, db)
    const toggle = await screen.findByRole('button', { name: db.moveInGuide[0].title })
    fireEvent.click(toggle)
    const chapter = within(screen.getByRole('region', { name: '입주 준비' }))
    expect(chapter.getAllByRole('term').map(el => el.textContent)).toEqual(['예약 창구', '장소'])
    expect(chapter.getAllByRole('definition')[0].textContent).toBe('2030.04.01.(월)\n08:00~17:00.\n점심시간 12:00~13:00')
    expect(chapter.getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(toggle)
    expect(chapter.queryByText('예약 창구')).toBeNull()
  })

  it('아직 내용을 넣지 않았으면 없다고 알린다', async () => {
    const db = createDemoDb()
    db.moveInGuide = []
    open(paths.moveInGuide, demoUids.residentA, db)
    await screen.findByText('아직 안내문이 없습니다', undefined, { timeout: 5000 })
  })
})

describe('사용법', () => {
  const flat = (list: RouteObject[], parent = ''): string[] =>
    list.flatMap((route) => [...(route.path && route.path !== '*' && !route.path.endsWith('/*') ? [`${parent}${route.path}`] : []), ...flat(route.children ?? [], parent)])

  it('모든 주소에 설명이 있고, 정해진 주소가 :id 주소에 가려지지 않는다', () => {
    const find = (list: GuideEntry[], path: string) => list.find(([pattern]) => matchPath(pattern, path))?.[0]
    const residents = flat(routes)
    expect(residents.length).toBeGreaterThan(20)
    for (const path of residents) expect(find(guides, path)).toBe(path)
    const admins = flat(adminRoutes).map((path) => `${paths.admin}/${path}`)
    expect(admins.length).toBeGreaterThan(8)
    for (const path of [paths.admin, ...admins]) expect(find(adminGuides, path)).toBe(path)
  })

  it.each([
    [paths.login, null],
    [paths.pending, demoUids.pending],
    [paths.defectPhotos, demoUids.residentA],
    [paths.defect('unit-1-1'), demoUids.residentA],
    [paths.report, demoUids.residentA],
    [paths.adminMembers, demoUids.admin],
    [paths.adminReports, demoUids.superAdmin],
  ])('%s에서 버튼을 누르면 그 화면의 설명이 열린다', async (path, uid) => {
    open(path, uid)
    const guide = [...guides, ...adminGuides].find(([pattern]) => matchPath(pattern, path))![1]
    fireEvent.click(await screen.findByRole('button', { name: '사용법' }, { timeout: 5000 }))
    expect(await screen.findByText(guide.about)).toBeTruthy()
    expect(screen.getByText(guide.steps[0])).toBeTruthy()
  })
})

describe('사진으로 나눠 등록', () => {
  const step = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name }, { timeout: 4000 })
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const pick = async (name: string) => fireEvent.click(await screen.findByRole('checkbox', { name }, { timeout: 4000 }))

  it('고른 사진으로 등록하면 목록으로 돌아오고, 쓴 사진은 빠지고, 다시 앞으로 가도 또 등록되지 않는다', async () => {
    const db = createDemoDb()
    const before = db.defects.length
    const { router } = open(paths.defects, demoUids.residentA, db)
    await title('우리 집 하자')
    fireEvent.click(await screen.findByRole('link', { name: '사진으로 등록 (7장)' }))
    await screen.findByText('남은 사진 7장')
    for (const name of ['사진 2', '사진 1', '사진 4']) await pick(name)
    press('3장으로 하자 등록')
    await step('어디에 있는 하자인가요?')
    // 사진은 제목이 나온 뒤에 따로 불러온다.
    await waitFor(() => expect(screen.getAllByRole('img', { name: '고른 사진' })).toHaveLength(3))
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText(/공간을 골라 주세요/)).toBeTruthy()
    // jsdom에서는 도면을 누른 좌표를 얻을 수 없어 목록에서 고른다.
    fireEvent.click(screen.getByRole('combobox', { name: /공간/ }))
    fireEvent.click(await screen.findByRole('option', { name: '거실' }))
    press('다음')
    await step('어떤 하자인가요?')
    fireEvent.click(screen.getByRole('button', { name: '벽' }))
    fireEvent.click(screen.getByRole('button', { name: '균열' }))
    press('다음')
    await step('고른 사진을 확인해 주세요')
    expect(screen.getAllByRole('button', { name: '빼기' })).toHaveLength(3)
    press('다음')
    await step('거실 벽 균열')
    press('등록하고 사진 목록으로')
    await screen.findByText('남은 사진 4장', {}, { timeout: 4000 })
    expect(router.state.location.pathname).toBe(paths.defectPhotos)
    expect(db.defects).toHaveLength(before + 1)
    expect(db.defects.at(-1)!.photos.map((photo) => [photo.id, photo.kind])).toEqual([['waiting-2', 'far'], ['waiting-1', 'near'], ['waiting-4', 'near']])
    await router.navigate(1)
    await step('등록할 사진이 없습니다')
    await router.navigate(-2)
    await title('우리 집 하자')
  })

  it('이미 쓴 사진으로 폼을 열면 등록할 수 없다', async () => {
    open(`${paths.defectPhotosNew}?ids=photo-unit-1-1-far,photo-unit-2-1-far,nope`, demoUids.residentA)
    await step('등록할 사진이 없습니다')
    expect(screen.queryByRole('button', { name: '다음' })).toBeNull()
  })
})

describe('동·호수 확인', () => {
  const type = (name: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const step = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name }, { timeout: 4000 })

  it('가입: 없는 호수는 막고, 타입을 확인한 뒤 계정을 만들고, 인증한 다음 도면을 고른다', async () => {
    const db = createDemoDb()
    const { router } = open(paths.signupEmail, null, db)
    const visited: string[] = []
    router.subscribe((state) => void visited.push(JSON.stringify(state.location)))
    await step('몇 동 몇 호인가요?')
    type('동', '999')
    type('호', '101')
    press('다음')
    expect((await screen.findAllByText(/단지에 없는 호수/)).length).toBeGreaterThan(0)
    type('동', '101')
    type('호', '1301')
    press('다음')
    await step('101동 1301호는 74A 타입으로 나와요. 맞나요?')
    press('네, 74A가 맞아요')
    await step('101동 1301호, 74A')
    // 로그인하지 않은 사람에게는 도면을 보여주지 않는다.
    expect(screen.queryByRole('group', { name: /도면/ })).toBeNull()
    type('이메일', 'first-visit@example.com')
    type('이름', '새사람')
    fireEvent.click(screen.getByRole('checkbox'))
    press('가입 신청')
    await title('이메일을 인증해 주세요')
    press('인증했어요 (초안)')
    await title('비밀번호를 정해 주세요')
    const password = screen.getByLabelText(/새 비밀번호/)
    fireEvent.change(password, { target: { value: 'too-short' } })
    press('저장')
    await screen.findByText('비밀번호는 10자 이상이어야 합니다.')
    fireEvent.change(password, { target: { value: 'long-enough-password' } })
    press('저장')
    await step('우리 집과 같은 도면은 어느 쪽인가요?')
    // 추정한 방향을 미리 골라 두면 확인 없이 누르게 된다.
    for (const name of ['기본 방향', '좌우 반전']) expect((screen.getByLabelText(name) as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('좌우 반전'))
    press('이 도면으로 신청')
    await title('관리자 승인을 기다리는 중입니다')
    expect(db.members.at(-1)?.unitRequest).toEqual({ dong: 101, ho: 1301, planType: '74A', mirrored: true })
    for (const secret of ['long-enough-password', 'first-visit@example.com', '새사람']) expect(visited.join()).not.toContain(secret)
  })
})

describe('승인된 뒤 도면 방향 고르기', () => {
  const guessedDb = () => {
    const db = createDemoDb()
    Object.assign(db.units.find((unit) => unit.id === 'unit-1')!, { mirrored: true, isOrientationChecked: false })
    return db
  }
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const unitOf = (db: DemoDb) => db.units.find((unit) => unit.id === 'unit-1')
  beforeEach(() => localStorage.clear())

  it('추정뿐이면 처음 연 화면보다 먼저 묻고, 고르면 그 화면으로 이어지며 가족에게는 다시 묻지 않는다', async () => {
    const db = guessedDb()
    open(paths.defectNew, demoUids.residentA, db)
    await title('도면 방향을 골라 주세요')
    await screen.findByText('우리 집과 같은 도면은 어느 쪽인가요?')
    for (const name of ['기본 방향', '좌우 반전']) expect((screen.getByLabelText(name) as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('기본 방향'))
    press('이 도면으로 정하기')
    await title('하자 등록')
    expect(unitOf(db)).toMatchObject({ mirrored: false, isOrientationChecked: true })
    cleanup()
    open(paths.home, demoUids.spouseA, db)
    await title('101동 1203호')
    expect(screen.queryByText('도면 방향을 골라 주세요')).toBeNull()
  })

  it('모르겠다고 하면 추정한 방향을 그대로 두고 이 기기에서 다시 묻지 않는다', async () => {
    const db = guessedDb()
    open(paths.home, demoUids.residentA, db)
    await screen.findByText('우리 집과 같은 도면은 어느 쪽인가요?')
    press('잘 모르겠어요. 나중에 고를게요')
    await title('101동 1203호')
    expect(unitOf(db)).toMatchObject({ mirrored: true, isOrientationChecked: false })
    cleanup()
    open(paths.home, demoUids.residentA, db)
    await title('101동 1203호')
    expect(await screen.findByRole('group', { name: '우리 집 도면' })).toBeTruthy()
    expect(screen.queryByText('도면 방향을 골라 주세요')).toBeNull()
  })

  it('내 정보에서 나중에 바꿀 수 있고, 지금 방향 그대로는 저장되지 않는다', async () => {
    const db = createDemoDb()
    open(paths.me, demoUids.residentA, db)
    fireEvent.click(await screen.findByRole('button', { name: '도면 방향 바꾸기' }))
    expect(((await screen.findByLabelText('기본 방향')) as HTMLInputElement).checked).toBe(true)
    press('이 도면으로 바꾸기')
    expect(unitOf(db)).toMatchObject({ mirrored: false })
    fireEvent.click(screen.getByLabelText('좌우 반전'))
    press('이 도면으로 바꾸기')
    expect(await screen.findByText('74A · 좌우 반전')).toBeTruthy()
    expect(unitOf(db)).toMatchObject({ mirrored: true, isOrientationChecked: true })
  })
})

describe('승인 대기 화면의 도면 방향', () => {
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  beforeEach(() => localStorage.clear())

  it('빠른 가입에서 모르겠다고 한 뒤에도 동·호수를 다시 적지 않고 방향만 고른다', async () => {
    const db = createDemoDb()
    const member = db.members.find((m) => m.uid === demoUids.pending)!
    Object.assign(member, { email: null, quickCode: '4821', unitRequest: { dong: 101, ho: 1301, planType: '74A', mirrored: null } })
    open(paths.pending, demoUids.pending, db)
    await screen.findByText('우리 집과 같은 도면은 어느 쪽인가요?')
    press('잘 모르겠어요. 관리자에게 맡길게요')
    await screen.findByRole('heading', { name: '4821' })
    press('도면 방향 고르기')
    fireEvent.click(await screen.findByLabelText('좌우 반전'))
    press('이 도면으로 바꾸기')
    expect(await screen.findByText('74A · 좌우 반전')).toBeTruthy()
    expect(member.unitRequest).toEqual({ dong: 101, ho: 1301, planType: '74A', mirrored: true })
    press('도면 방향 고치기')
    press('바꾸지 않기')
    expect(screen.getByRole('button', { name: '동·호수 고치기' })).toBeTruthy()
  })

  it('빠른 가입에서 타입이 다른 호수로 고치면 신청한 뒤에 그 집 도면을 묻는다', async () => {
    const db = createDemoDb()
    const member = db.members.find((m) => m.uid === demoUids.pending)!
    Object.assign(member, { email: null, quickCode: '4821', unitRequest: { dong: 104, ho: 502, planType: '59A', mirrored: null } })
    open(paths.pending, demoUids.pending, db)
    fireEvent.click(await screen.findByRole('button', { name: '동·호수 고치기' }))
    fireEvent.change(await screen.findByRole('textbox', { name: /^동/ }), { target: { value: '101' } })
    fireEvent.change(screen.getByRole('textbox', { name: /^호/ }), { target: { value: '1301' } })
    press('다음')
    fireEvent.click(await screen.findByRole('button', { name: '네, 74A가 맞아요' }))
    fireEvent.click(await screen.findByRole('button', { name: '신청하기' }))
    await screen.findByText('우리 집과 같은 도면은 어느 쪽인가요?')
  })
})

describe('빠른 가입', () => {
  const type = (name: string | RegExp, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('쉬운 번호는 막고, 신청하면 카페에 남길 신청번호가 나온다. 승인되면 다른 기기에서 로그인한다', async () => {
    const db = createDemoDb()
    open(paths.signupQuick, null, db)
    await title('빠른 가입')
    type(/^동/, '101')
    type(/^호/, '1203')
    type(/카페 닉네임/, '바다맘')
    type(/간편번호/, '123456')
    fireEvent.click(screen.getByRole('checkbox'))
    press('신청하기')
    expect((await screen.findAllByText(/맞히기 쉬운 번호/)).length).toBeGreaterThan(0)
    expect(db.members.some((m) => m.name === '바다맘')).toBe(false)
    type(/간편번호/, '730518')
    press('신청하기')
    await screen.findByText('우리 집과 같은 도면은 어느 쪽인가요?')
    const member = db.members.find((m) => m.name === '바다맘')!
    for (const name of ['기본 방향', '좌우 반전']) expect((screen.getByLabelText(name) as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('좌우 반전'))
    press('이 도면으로 신청')
    await title('관리자 승인을 기다리는 중입니다')
    expect(member.unitRequest).toMatchObject({ mirrored: true })
    expect(await screen.findByRole('heading', { name: member.quickCode! })).toBeTruthy()
    expect(document.body.textContent).toContain('간편번호 6자리와 동·호수는 카페에 쓰지 마세요')
    expect(document.body.textContent).not.toContain('730518')
    cleanup()

    Object.assign(member, { approval: 'approved', unitId: 'unit-1', unitRequest: null })
    open(paths.login, null, db)
    await title('로그인')
    type(/^동/, '101')
    type(/^호/, '1203')
    type(/카페 닉네임/, '바다맘')
    fireEvent.change(screen.getByLabelText(/간편번호/), { target: { value: '730518' } })
    press('로그인')
    expect(await title('101동 1203호')).toBeTruthy()
  })

  it('관리자는 승인할 때 카페 댓글의 신청번호와 맞춰 보고, 관리자로 지정하는 버튼은 보지 못한다', async () => {
    const db = createDemoDb()
    open(paths.adminMembers, demoUids.superAdmin, db)
    await title(/회원/)
    const row = (await screen.findByText(/신청번호 4827/)).closest('tr')!
    fireEvent.click(within(row).getByRole('button', { name: '승인' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('신청번호 4827')
    fireEvent.click(within(dialog).getByRole('button', { name: '승인' }))
    await waitFor(() => expect(db.members.find((m) => m.uid === demoUids.quick)?.approval).toBe('approved'))
  })
})

describe('승인 대기 화면', () => {
  afterEach(() => localStorage.clear())
  const newcomer = (planType: '74A' | null) => {
    const db = createDemoDb()
    db.members.find((m) => m.uid === demoUids.newcomer)!.unitRequest!.planType = planType
    return db
  }

  it('고를 도면이 없으면 신청하기를 다시 누르게 하지 않고 바로 기다리는 화면을 보여준다', async () => {
    open(paths.pending, demoUids.newcomer, newcomer(null))
    await title('관리자 승인을 기다리는 중입니다')
    expect(screen.queryByRole('button', { name: '신청하기' })).toBeNull()
  })

  it('방향을 관리자에게 맡기면 다시 들어와도 묻지 않는다', async () => {
    const db = newcomer('74A')
    open(paths.pending, demoUids.newcomer, db)
    fireEvent.click(await screen.findByRole('button', { name: /관리자에게 맡길게요/ }, { timeout: 4000 }))
    await title('관리자 승인을 기다리는 중입니다')
    cleanup()
    open(paths.pending, demoUids.newcomer, db)
    await title('관리자 승인을 기다리는 중입니다')
    expect(screen.queryByRole('button', { name: /관리자에게 맡길게요/ })).toBeNull()
  })
})

describe('관리자 화면', () => {
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  /** 검색은 입력이 멈춘 뒤 서버에 묻는다. 찾은 회원 한 명만 남을 때까지 기다린다. */
  const onlyDetail = () => screen.findByRole('button', { name: '자세히' }, { timeout: 4000 })

  // jsdom에는 showModal이 없다.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  })

  it('회원을 찾아 사유를 적고 관리자로 지정한다', async () => {
    const db = createDemoDb()
    open(paths.adminMembers, demoUids.superAdmin, db)
    fireEvent.click(await screen.findByRole('button', { name: /전체 회원/ }, { timeout: 4000 }))
    fireEvent.change(await screen.findByRole('searchbox', { name: '검색' }), { target: { value: '101동 1204호' } })
    fireEvent.click(await onlyDetail())
    fireEvent.click(await screen.findByRole('button', { name: '관리자로 지정' }))
    const target = db.members.find((m) => m.uid === demoUids.residentB)!
    const reason = await screen.findByRole('textbox', { name: /사유/ })
    press('관리자로 지정')
    expect(target.role).toBe('resident')
    fireEvent.change(reason, { target: { value: '동대표' } })
    press('관리자로 지정')
    await waitFor(() => expect(target.role).toBe('admin'))
    expect(db.logs[0]).toMatchObject({ action: '역할 변경: 일반 → 관리자', reason: '동대표', targetUid: demoUids.residentB })
  })

  it('완전 삭제는 정지한 회원에게만 나오고, 남길지 고르고 이름을 그대로 적어야 눌린다', async () => {
    const db = createDemoDb()
    open(paths.adminMembers, demoUids.superAdmin, db)
    const find = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /전체 회원/ }, { timeout: 4000 }))
      fireEvent.change(await screen.findByRole('searchbox', { name: '검색' }), { target: { value: '김하늘' } })
      fireEvent.click(await onlyDetail())
    }
    await find()
    expect(await screen.findByText(/먼저 일시 정지해 주세요/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '완전 삭제' })).toBeNull()
    cleanup()

    db.members.find((m) => m.uid === demoUids.residentA)!.approval = 'suspended'
    open(paths.adminMembers, demoUids.superAdmin, db)
    await find()
    fireEvent.click(await screen.findByRole('button', { name: '완전 삭제' }))
    const name = await screen.findByRole('textbox', { name: /이름을 그대로/ })
    const isBlocked = () => {
      const button = screen.getByRole('button', { name: '완전히 삭제' })
      return button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true'
    }
    fireEvent.change(name, { target: { value: '김하늘' } })
    expect(isBlocked()).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /누가 올렸는지만/ }))
    expect(isBlocked()).toBe(false)
    fireEvent.change(name, { target: { value: '김하' } })
    expect(isBlocked()).toBe(true)
    fireEvent.change(name, { target: { value: '김하늘' } })
    press('완전히 삭제')
    await waitFor(() => expect(db.members.some((m) => m.uid === demoUids.residentA)).toBe(false))
    expect(db.defects.some((d) => d.id === 'unit-1-1')).toBe(true)
    expect(db.defects.some((d) => d.id === 'common-2')).toBe(false)
  })

  it('관리자에게는 완전 삭제가 보이지 않는다', async () => {
    open(paths.adminMembers, demoUids.admin)
    fireEvent.click(await screen.findByRole('button', { name: /전체 회원/ }, { timeout: 4000 }))
    fireEvent.change(await screen.findByRole('searchbox', { name: '검색' }), { target: { value: '한지우' } })
    fireEvent.click(await onlyDetail())
    expect(await screen.findByRole('button', { name: '정지 해제' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '완전 삭제' })).toBeNull()
  })

  it('관리자에게는 역할 지정, 통계, 세대 하자 메뉴가 보이지 않는다', async () => {
    open(paths.adminMembers, demoUids.admin)
    fireEvent.click(await screen.findByRole('button', { name: /전체 회원/ }, { timeout: 4000 }))
    fireEvent.change(await screen.findByRole('searchbox', { name: '검색' }), { target: { value: '101동 1204호' } })
    fireEvent.click(await onlyDetail())
    expect(await screen.findByRole('button', { name: '일시 정지' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /지정/ })).toBeNull()
    for (const name of ['세대별 통계', '세대 하자', '리포트', '도면', '변경 기록']) expect(screen.queryByRole('link', { name })).toBeNull()
  })

  it('관리자가 최고 관리자를 열면 바꾸는 버튼이 없다', async () => {
    open(paths.adminMembers, demoUids.admin)
    fireEvent.click(await screen.findByRole('button', { name: /전체 회원/ }, { timeout: 4000 }))
    fireEvent.change(await screen.findByRole('searchbox', { name: '검색' }), { target: { value: '배시우' } })
    fireEvent.click(await onlyDetail())
    expect(await screen.findByText(/최고 관리자만 바꿉니다/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /정지|이사|지정|변경/ })).toBeNull()
  })

  it('최고 관리자는 세대별 통계를 본다', async () => {
    open(paths.adminStats, demoUids.superAdmin)
    await title('세대별 하자 통계')
    const link = await screen.findByRole('link', { name: '101동 1203호' })
    expect(link.getAttribute('href')).toContain(paths.adminDefects)
    expect(screen.getByRole('link', { name: '세대별 통계' })).toBeTruthy()
  })

  it('홈에서 처리 상태를 누르면 그 상태의 시설 하자만 나온다', async () => {
    open(`${paths.adminCommon}?status=doing`, demoUids.admin)
    expect(await screen.findByText(/비가 오면 물이 고여/, {}, { timeout: 4000 })).toBeTruthy()
    expect(screen.queryByText(/안쪽 문에 깊게/)).toBeNull()
  })
})

describe('관리자 목록은 한 쪽씩 보여준다', () => {
  const many = (count: number) => {
    const db = createDemoDb()
    const base = db.defects.find((d) => d.id === 'unit-1-1')!
    db.defects = Array.from({ length: count }, (_, i) => ({ ...base, id: `many-${i + 1}`, no: i + 1, note: `설명 ${i + 1}번`, photos: [] }))
    return db
  }
  const rowCount = () => screen.getAllByRole('row').length - 1

  it('쪽을 넘기면 주소에 남고, 조건을 바꾸면 첫 쪽으로 돌아간다', async () => {
    const { router } = open(paths.adminDefects, demoUids.superAdmin, many(45))
    expect(await screen.findByText('45건 중 1~20', {}, { timeout: 5000 })).toBeTruthy()
    expect(rowCount()).toBe(20)
    fireEvent.click(within(screen.getByRole('navigation', { name: '쪽 이동' })).getByRole('button', { name: /3/ }))
    expect(await screen.findByText('45건 중 41~45')).toBeTruthy()
    expect(rowCount()).toBe(5)
    expect(router.state.location.search).toBe('?page=3')

    fireEvent.change(screen.getByRole('searchbox', { name: '검색' }), { target: { value: '설명 45번' } })
    expect(await screen.findByText('1건')).toBeTruthy()
    expect(new URLSearchParams(router.state.location.search).get('page')).toBeNull()
    expect(screen.queryByRole('navigation', { name: '쪽 이동' })).toBeNull()
  })

  it('메뉴를 다시 눌러 조건이 풀리면 검색 칸도 비워진다', async () => {
    const { router } = open(`${paths.adminDefects}?q=${encodeURIComponent('설명 45번')}`, demoUids.superAdmin, many(45))
    expect(await screen.findByText('1건', {}, { timeout: 5000 })).toBeTruthy()
    await router.navigate(paths.adminDefects)
    expect(await screen.findByText('45건 중 1~20')).toBeTruthy()
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: '검색' }).value).toBe('')
  })

  it('화면은 전체를 한 번에 주는 기능을 부르지 않는다. 리포트만 예외다', () => {
    const files = import.meta.glob<string>(['../pages/**/*.tsx', '../layouts/*.tsx'], { query: '?raw', import: 'default', eager: true })
    const users = Object.entries(files).filter(([, text]) => /\.admin(Members|Units|Logs|Defects|Common)\(/.test(text)).map(([file]) => file)
    expect(users).toEqual(['../pages/report/ReportPage.tsx'])
  })
})

it('빠른 가입은 저장소 보관에 동의해야 신청된다', async () => {
  open(paths.signupQuick, null)
  await title('빠른 가입')
  expect(screen.getByRole('checkbox', { name: /저장소에 보관하는 데 동의합니다/ })).toBeTruthy()
  expect(screen.queryByText('누가 무엇을 보나요?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '신청하기' }))
  expect(await screen.findByText('동의해야 신청할 수 있습니다.')).toBeTruthy()
})

it.each([null, demoUids.pending, demoUids.residentA])('개인정보 안내는 누구나 볼 수 있다 (%s)', async (uid) => {
  open(paths.privacy, uid)
  await title('개인정보 안내')
  expect(screen.getByRole('link', { name: 'haja28886@gmail.com' }).getAttribute('href')).toBe('mailto:haja28886@gmail.com')
})

describe('하자 등록의 부위와 증상', () => {
  const choices = (name: string) => within(screen.getByRole('group', { name })).getAllByRole('button').map((button) => button.textContent)

  const editWhat = async (db?: DemoDb) => {
    open(paths.defectEdit('unit-1-1'), demoUids.residentA, db)
    fireEvent.click(await screen.findByRole('button', { name: '다음' }))
    await screen.findByRole('group', { name: '증상' })
  }

  it("'설비'로 등록한 글을 고칠 때는 원래 고른 값이 남아 있다", async () => {
    const db = createDemoDb()
    Object.assign(db.defects.find((d) => d.id === 'unit-1-1')!, { part: '설비', symptom: '작동 불량', trade: '전기' })
    await editWhat(db)
    const part = within(screen.getByRole('group', { name: '부위' }))
    expect(part.getByRole('button', { name: '설비' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '작동 불량' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('부위를 바꾸면 그 부위에 없는 증상은 고른 표시가 풀린다', async () => {
    await editWhat()
    fireEvent.click(screen.getByRole('button', { name: '바닥' }))
    expect(choices('부위')).not.toContain('설비')
    fireEvent.click(screen.getByRole('button', { name: '물 고임' }))
    fireEvent.click(screen.getByRole('button', { name: '벽' }))
    expect(screen.queryByRole('button', { name: '물 고임' })).toBeNull()
    expect(within(screen.getByRole('group', { name: '증상' })).queryAllByRole('button', { pressed: true })).toEqual([])
  })

  it("부위와 증상에서 '기타'를 고르면 칸이 나오고, 적어야 넘어가며, 적은 말이 제목에 나온다", async () => {
    const db = createDemoDb()
    await editWhat(db)
    expect(screen.queryByRole('textbox', { name: /직접 입력/ })).toBeNull()
    for (const name of ['부위', '증상']) fireEvent.click(within(screen.getByRole('group', { name })).getByRole('button', { name: '기타' }))
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('어느 부위인지 적어 주세요.')).toBeTruthy()
    expect(screen.getByText('어떤 증상인지 적어 주세요.')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /부위 직접 입력/ }), { target: { value: '빨래 건조대' } })
    fireEvent.change(screen.getByRole('textbox', { name: /증상 직접 입력/ }), { target: { value: '커버 누락' } })
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    await screen.findByRole('heading', { name: /사진/ })
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByRole('heading', { name: /빨래 건조대 커버 누락$/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '저장하기' }))
    await waitFor(() => expect(db.defects.find((d) => d.id === 'unit-1-1')).toMatchObject({ part: '기타', partDetail: '빨래 건조대', symptom: '기타', symptomDetail: '커버 누락' }))
  })

  it("공용부 장소에서 '기타'를 고르면 자세한 위치를 적어야 넘어간다", async () => {
    open(paths.commonNew, demoUids.residentA)
    fireEvent.click(await screen.findByRole('radio', { name: /함께 쓰는 아파트 시설/ }))
    fireEvent.click(within(await screen.findByRole('group', { name: '장소' })).getByRole('button', { name: '기타' }))
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText(/어디인지 적어 주세요/)).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /자세한 위치/ }), { target: { value: '정문 옆' } })
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByRole('group', { name: '부위' })).toBeTruthy()
  })
})

describe('도면 번호의 색과 모양 범례', () => {
  it.each([paths.home, paths.floorplan])('%s에 상태 세 가지가 나온다', async (path) => {
    open(path, demoUids.residentA)
    const legend = await screen.findByRole('group', { name: '도면 번호의 색과 모양' }, { timeout: 5000 })
    for (const name of ['미처리', '처리 중', '완료']) expect(within(legend).getByRole('img', { name })).toBeTruthy()
  })

  it('처리 상태가 없는 우리 타입 글은 번호에도 상태를 붙이지 않는다', async () => {
    open(paths.commonType, demoUids.residentA)
    const plan = await screen.findByRole('group', { name: /이웃이 올린 하자 위치/ }, { timeout: 5000 })
    const pins = within(plan).getAllByRole('button')
    expect(pins.length).toBeGreaterThan(0)
    for (const pin of pins) expect(pin.getAttribute('aria-label')).not.toMatch(/미처리|처리 중|완료/)
  })
})

describe('UI 개편 회귀: 입주민·관리자 홈, 제목·초점, 목록 낭독', () => {
  it('입주민 홈은 정적 탭 제목을 쓰고 목적지별 링크와 목록 날짜 역할을 구분한다', async () => {
    open(paths.home, demoUids.residentA)
    await title('101동 1203호')
    expect(document.title).toBe('입주민 홈 · 하자 관리')
    expect(document.title).not.toContain('101동')

    expect(screen.getByRole('link', { name: '도면과 목록 보기' }).getAttribute('href')).toBe(paths.floorplan)
    expect(screen.getByRole('link', { name: '공용부 전체 보기' }).getAttribute('href')).toBe(paths.common)
    expect(screen.queryByRole('link', { name: '모두 보기' })).toBeNull()
    expect(screen.getByRole('link', { name: /우리 집 하자 미처리 \d+건 보기/ }).getAttribute('href')).toBe(`${paths.defects}?status=open`)

    // 목록의 상태 도형은 장식 처리되어 중복 낭독하지 않고 완료일/등록일을 구분한다.
    const commonList = within(screen.getByRole('region', { name: '최근 공용부 하자' })).getByRole('list')
    expect(within(commonList).queryByRole('img', { name: /미처리|처리 중|완료/ })).toBeNull()
    expect(commonList.textContent).toMatch(/등록일|완료일/)
  })

  it('호수 미연결 입주민은 내 정보 이동 링크를 보고, 도면만 없는 세대는 등록과 상태를 유지한다', async () => {
    open(paths.home, demoUids.admin)
    await title('홈')
    expect(screen.getByRole('link', { name: '내 정보에서 동·호수 확인' }).getAttribute('href')).toBe(paths.me)
    expect(screen.queryByRole('link', { name: '하자 등록' })).toBeNull()
    expect(screen.queryByRole('group', { name: '우리 집 도면' })).toBeNull()
    cleanup()

    open(paths.home, demoUids.otherType)
    await title('104동 502호')
    expect(screen.getByRole('link', { name: '하자 등록' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /우리 집 하자 미처리/ })).toBeTruthy()
    expect(screen.queryByRole('group', { name: '우리 집 도면' })).toBeNull()
    expect(screen.getByRole('link', { name: '공용부 전체 보기' })).toBeTruthy()
  })

  it('승인된 입주민의 호수 변경 대기 상태에서도 내 정보에서 로그아웃할 수 있다', async () => {
    const db = createDemoDb()
    db.members.find((m) => m.uid === demoUids.residentA)!.unitRequest = { dong: 102, ho: 705, planType: '74A', mirrored: null }
    const { router } = open(paths.me, demoUids.residentA, db)
    await title('내 정보')
    expect(document.title).toBe('내 정보 · 하자 관리')
    expect(await screen.findByText('102동 705호로 변경 신청 중')).toBeTruthy()
    const logoutButtons = screen.getAllByRole('button', { name: '로그아웃' })
    expect(logoutButtons).toHaveLength(1)
    fireEvent.click(logoutButtons[0])
    await waitFor(() => expect(router.state.location.pathname).toBe(paths.login))
    // 주소가 먼저 바뀌고 제목과 초점은 화면이 그려진 뒤에 바뀐다.
    await waitFor(() => expect(document.title).toBe('로그인 · 하자 관리'))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: '로그인' }))
  })

  it('관리자 홈은 공개 범위 안내, 경고 배지, 검토 항목 이동 계약, 빈 기록 안내를 만족한다', async () => {
    open(paths.admin, demoUids.admin)
    await title('관리자 홈')
    expect(document.title).toBe('관리자 홈 · 하자 관리')

    expect(await screen.findByText('승인 전에는 글쓴이와 관리자만 볼 수 있습니다.')).toBeTruthy()
    expect(screen.queryByText(/승인하기 전에는 글쓴이만 봅니다/)).toBeNull()
    expect(screen.getByRole('link', { name: /가입·호수 변경 승인 대기 \d+건/ }).getAttribute('href')).toBe(paths.adminMembers)
    expect(screen.getByRole('link', { name: /시설·타입 글 승인 대기 \d+건/ }).getAttribute('href')).toBe(paths.adminCommon)
    expect(screen.getByRole('link', { name: /도면 방향 미확인 \d+세대/ }).getAttribute('href')).toBe(`${paths.adminUnits}?only=unchecked`)
    expect(screen.getByRole('link', { name: /아파트 시설 하자 미처리 \d+건 보기/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '세대 하자' })).toBeNull()

    // 사이드 메뉴 배지는 승인 대기 경고 계열과 접근성 이름을 사용한다.
    const memberNav = await screen.findByRole('link', { name: /회원, 승인 대기 \d+건/ })
    expect(memberNav.querySelector('[data-variant="warning"]')).toBeTruthy()
    expect(memberNav.querySelector('[data-variant="error"]')).toBeNull()
    expect(screen.getByRole('link', { name: '입주민 화면 보기' }).getAttribute('data-variant')).toBe('permission')
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeTruthy()
    cleanup()

    // 대기 0건과 최근 변경 0건(최고 관리자) 확인
    const emptyDb = createDemoDb()
    emptyDb.members.forEach((m) => {
      if (m.approval === 'pending') m.approval = 'approved'
      m.unitRequest = null
    })
    emptyDb.defects.forEach((d) => {
      if (d.review === 'pending') d.review = 'approved'
    })
    emptyDb.units.forEach((u) => {
      u.isOrientationChecked = true
    })
    emptyDb.logs = []
    open(paths.admin, demoUids.superAdmin, emptyDb)
    await title('관리자 홈')
    expect(await screen.findByRole('link', { name: '가입·호수 변경 승인 대기 0건' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '시설·타입 글 승인 대기 0건' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '도면 방향 미확인 0세대' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /세대 하자 미처리 \d+건 보기/ })).toBeTruthy()
    expect(screen.getByText('아직 변경 기록이 없습니다')).toBeTruthy()
    const zeroNav = screen.getByRole('link', { name: '회원, 승인 대기 0건' })
    expect(zeroNav.querySelector('[data-variant="neutral"]')).toBeTruthy()
  })

  it('실제 경로 이동에서만 제목으로 초점을 옮기고, 필터 변경과 사용법 닫기에서는 초점을 유지한다', async () => {
    const { router } = open(paths.home, demoUids.residentA)
    await title('101동 1203호')

    // 사용법을 열고 닫아도 경로가 같으므로 제목으로 초점을 빼앗지 않는다.
    const helpBtn = screen.getByRole('button', { name: '사용법' })
    helpBtn.focus()
    fireEvent.click(helpBtn)
    expect(await screen.findByText(/우리 집 하자가 얼마나 남았는지/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Close|닫기/ }))
    expect(document.activeElement).not.toBe(screen.getByRole('heading', { level: 1 }))

    // 실제 경로가 바뀌면 새 화면 제목으로 초점이 이동한다.
    await router.navigate(paths.defects)
    const defectsHeading = await title('우리 집 하자')
    expect(document.activeElement).toBe(defectsHeading)

    // 같은 경로의 쿼리 필터만 바뀌면 초점을 빼앗지 않는다.
    const searchLink = screen.getByRole('link', { name: '내 정보' })
    searchLink.focus()
    await router.navigate(`${paths.defects}?status=open`)
    expect(document.activeElement).toBe(searchLink)
  })
})
