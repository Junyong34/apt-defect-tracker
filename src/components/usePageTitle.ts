import { createContext, use, useEffect, type RefObject } from 'react'
import { matchPath } from 'react-router'
import { paths } from '../app/paths'

type RouteTitleEntry = [pattern: string, title: string]

/** 정적 화면 이름만 매핑한다. 동·호수나 사람 이름은 탭 제목에 넣지 않는다. */
const ROUTE_TITLES: RouteTitleEntry[] = [
  [paths.login, '로그인'],
  [paths.signup, '가입 신청'],
  [paths.signupQuick, '빠른 가입'],
  [paths.signupEmail, '이메일로 가입'],
  [paths.resetPassword, '비밀번호 재설정'],
  [paths.verifyEmail, '이메일 인증'],
  [paths.newPassword, '비밀번호 정하기'],
  [paths.pending, '승인 대기'],
  [paths.privacy, '개인정보 안내'],

  [paths.home, '입주민 홈'],
  [paths.defectNew, '하자 등록'],
  [paths.defectPhotosNew, '사진으로 하자 등록'],
  [paths.defectPhotos, '사진으로 등록'],
  [paths.defectsDeleted, '지운 글'],
  [paths.defectEdit(), '하자 수정'],
  [paths.defect(), '하자 상세'],
  [paths.defects, '우리 집 하자'],
  [paths.floorplan, '우리 집 도면'],
  [paths.commonNew, '공용부 하자 올리기'],
  [paths.commonMine, '내가 올린 글'],
  [paths.commonTypeNew, '우리 타입 하자 올리기'],
  [paths.commonType, '우리 타입 하자'],
  [paths.commonEdit(), '공용부 하자 수정'],
  [paths.commonDefect(), '공용부 하자 상세'],
  [paths.common, '공용부 하자'],
  [paths.report, '리포트'],
  [paths.contacts, '연락처'],
  [paths.moveInGuide, '입주안내문'],
  [paths.me, '내 정보'],

  [paths.admin, '관리자 홈'],
  [paths.adminMembers, '회원'],
  [paths.adminCommonDefect(), '공용부 하자 검토'],
  [paths.adminCommon, '공용부 하자'],
  [paths.adminStats, '세대별 하자 통계'],
  [paths.adminDefect(), '세대 하자 상세'],
  [paths.adminDefects, '세대 하자'],
  [paths.adminUnits, '동·호수'],
  [paths.adminContacts, '연락처 관리'],
  [paths.adminFloorplans, '도면'],
  [paths.adminReports, '관리자 리포트'],
  [paths.adminLogs, '변경 기록'],
]

export function pageTitleForPath(pathname: string): string {
  return ROUTE_TITLES.find(([pattern]) => matchPath(pattern, pathname))?.[1] ?? '페이지를 찾을 수 없습니다'
}

/** 탭과 방문 기록에는 동·호수와 글 내용이 들어가지 않도록 화면 이름만 쓴다. */
export function usePageTitle(name: string, isEnabled = true) {
  useEffect(() => {
    if (!isEnabled) return
    const title = `${name} · 하자 관리`
    document.title = title
    return () => {
      if (document.title === title) document.title = '하자 관리'
    }
  }, [name, isEnabled])
}

export type RouteFocusController = {
  hasShell: boolean
  registerHeading: (element: HTMLElement | null) => void
}

export const RouteFocusContext = createContext<RouteFocusController>({
  hasShell: false,
  registerHeading: () => {},
})

/** RouteShell 바깥(단독 테스트 등)에서만 탭 제목을 보완하고, 실제 경로 이동 시 제목으로 초점을 옮긴다. */
export function useRouteHeadingFocus(ref: RefObject<HTMLElement | null>, fallbackTitle?: string) {
  const { hasShell, registerHeading } = use(RouteFocusContext)
  usePageTitle(fallbackTitle ?? '', !hasShell && Boolean(fallbackTitle))

  useEffect(() => {
    registerHeading(ref.current)
    return () => registerHeading(null)
  }, [ref, registerHeading])
}
