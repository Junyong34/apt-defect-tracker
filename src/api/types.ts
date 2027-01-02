import type { Contact, ContactInput } from '../domain/contacts'
import type { GuideSection } from '../domain/moveInGuide'
import type {
  Approval,
  DefectInput,
  DefectView,
  Floorplan,
  LogEntry,
  Member,
  PlanType,
  QuickInput,
  Relation,
  Role,
  Status,
  Unit,
  UnitLabel,
  UnitRequest,
} from '../domain/types'

export type Me = Omit<Member, 'unitId'> & { unit: Unit | null }
export type MemberRow = Me & {
  /** 신청한 호수에 이미 승인된 사람. 관리자가 가짜 가족을 걸러내는 근거다. */
  sameUnitNames: string[]
  /** 신청한 호수에 원래 저장된 값. 신청 내용과 다르면 관리자에게 알린다. */
  requestedUnit: Unit | null
  /** 이미 있는 빠른 가입 회원과 호수·닉네임이 같다. 승인하면 그 회원의 간편번호가 바뀐다. */
  resetsPin: boolean
  /** 보는 사람이 이 신청을 승인하거나 반려할 수 있는지 */
  canDecide: boolean
  /** 보는 사람이 이 회원을 정지하거나 이사 처리할 수 있는지 */
  canManage: boolean
}
/** 완전 삭제하면 지워질 건수. shared는 다른 사람도 쓰고 있어 지울지 골라야 하는 것이다. */
export type ErasePreview = {
  posts: number
  photos: number
  sharedPosts: number
  sharedPhotos: number
  /** 함께 쓰는 글이 있는 집에 지금 연결된 다른 회원 */
  sharedWith: string[]
}
export type Summary = {
  waitingMembers: number
  waitingCommon: number
  common: Record<Status, number>
  /** 방향이 추정으로만 정해진 호수 */
  uncheckedUnits: number
}
export type UnitStat = { unit: Unit; counts: Record<Status, number>; lastCreatedOn: string }
/** 최고 관리자만 보는 통계 */
export type Stats = {
  unitCount: number
  unit: Record<Status, number>
  /** 하자가 한 건이라도 있는 세대 */
  units: UnitStat[]
  photoBytes: number
  /** 완료되지 않은 세대 하자와 시설 하자를 공종별로 센 값. 많은 순 */
  openByTrade: { trade: string; count: number }[]
}
export type FloorplanRow = { type: PlanType; plan: Floorplan | null }

/** 목록의 한 쪽. 거르기와 검색은 서버가 하고 PAGE_SIZE만큼만 내려온다. */
export type Paged<T> = {
  rows: T[]
  /** 조건에 맞는 전체 건수 */
  total: number
  /** 실제로 내려온 쪽. 없는 쪽을 물으면 가장 가까운 쪽이 온다. */
  page: number
}
/** 조건과 상관없이 센, 승인을 기다리는 건수와 전체 건수 */
type QueueCounts = { waiting: number; all: number }
export type DefectFilter = { status?: Status; dong?: number; /** 빈 문자열이면 공종을 모르는 것만 */ trade?: string; words?: string }
/** status를 고르면 공개된 시설 글만 나온다. */
export type CommonFilter = { isWaiting?: boolean; status?: Status; scope?: 'common' | 'type'; words?: string }
export type MemberFilter = { isWaiting?: boolean; state?: Role | Approval; words?: string }
export type UnitFilter = { dong?: number; /** 호수에 들어 있는 숫자 */ ho?: string; isUncheckedOnly?: boolean }
export type LogFilter = { action?: string; words?: string; targetUid?: string }
export type UnitRow = Unit & { /** 승인된 사람 */ people: string[] }

/** 화면이 쓰는 유일한 데이터 통로. 권한은 이 인터페이스를 구현하는 쪽에서 검사한다. */
export type Api = {
  me(): Promise<Me>
  /** 가입 화면에서 로그인 전에 쓴다. 단지에 있는 호수인지와 평면 타입만 알려준다. 누가 사는지는 알려주지 않는다. */
  lookupUnit(address: UnitLabel): Promise<{ planType: PlanType | null }>
  /** 가입 신청, 반려 뒤 다시 신청, 호수 변경 신청 */
  requestUnit(request: UnitRequest): Promise<void>
  floorplan(type: PlanType): Promise<Floorplan | null>
  /** 우리 집 도면의 방향. 같은 호수의 가족에게도 적용된다. */
  setDirection(mirrored: boolean): Promise<void>

  household(): Promise<string[]>
  /** 등록한 순서 */
  listContacts(): Promise<Contact[]>
  /** 입주안내문에 나온 순서 */
  listMoveInGuide(): Promise<GuideSection[]>
  listDefects(): Promise<DefectView[]>
  createDefect(input: DefectInput): Promise<string>
  listCommon(): Promise<DefectView[]>
  /** 내가 올린 시설 글과 타입 글 */
  listMyPosts(): Promise<DefectView[]>
  /** 우리 집과 같은 평면 타입의 승인된 글 */
  listType(): Promise<DefectView[]>
  createType(input: DefectInput): Promise<string>
  markSame(id: string, hasSame: boolean): Promise<void>
  createCommon(input: DefectInput): Promise<string>
  getDefect(id: string): Promise<DefectView>
  updateDefect(id: string, input: DefectInput): Promise<void>
  /**
   * 우리 집 하자와, 공개되지 않은 내 공용부 글만 지운다. 관리자도 남의 글은 지우지 못한다.
   * 실제로 지우지 않고 deletedOn만 채운다.
   */
  deleteDefect(id: string): Promise<void>
  /** 내가 되살릴 수 있는 지운 글 */
  listDeleted(): Promise<DefectView[]>
  restoreDefect(id: string): Promise<void>
  setDefectStatus(id: string, status: Status, donePhotoId?: string): Promise<void>
  /** isWaiting이면 아직 하자를 정하지 않은 사진으로 모아 둔다. */
  uploadPhoto(file: Blob, isWaiting?: boolean): Promise<string>
  /** 내가 미리 올렸고 아직 하자에 붙이지 않은 사진 id. 올린 순서. 가족에게도 보이지 않는다. */
  listWaitingPhotos(): Promise<string[]>
  /** 목록에서만 뺀다. 파일은 지우지 않는다. */
  dropWaitingPhotos(ids: string[]): Promise<void>
  photoUrl(id: string): Promise<string>

  adminSummary(): Promise<Summary>
  /** 오래 기다린 신청부터 */
  adminMemberPage(filter: MemberFilter, page: number): Promise<Paged<MemberRow> & QueueCounts>
  /** 전체를 한 번에 준다. 아직 배포하지 않은 이전 화면만 부르며, 화면을 배포한 뒤 DB 함수와 함께 없앤다. */
  adminMembers(): Promise<MemberRow[]>
  /** seen은 관리자가 화면에서 본 신청이다. 그사이 신청이 바뀌었으면 승인하지 않고 conflict를 낸다. */
  adminApproveMember(uid: string, seen: UnitRequest): Promise<void>
  adminRejectMember(uid: string, reason: string): Promise<void>
  adminSuspendMember(uid: string, reason: string): Promise<void>
  adminRestoreMember(uid: string): Promise<void>
  adminMoveOutMember(uid: string, reason: string): Promise<void>
  /** 최고 관리자만 */
  adminSetRole(uid: string, role: Role, reason: string): Promise<void>
  /** 최고 관리자만. 승인된 회원과 관리자는 먼저 권한을 거둬야 한다. */
  adminErasePreview(uid: string): Promise<ErasePreview>
  /**
   * 최고 관리자만. 가입 정보, 로그인 계정, 글, 사진, 기록의 이름을 실제로 지운다. 되돌릴 수 없다.
   * typedName은 손으로 적은 회원 이름, seen은 화면에서 본 건수다. 함께 쓰는 것이 있으면 keepShared를 반드시 고른다.
   */
  adminEraseMember(uid: string, typedName: string, seen: ErasePreview, keepShared: boolean | null): Promise<void>
  /** 최고 관리자만. DB에서는 지웠고 저장소에는 아직 남은 사진 파일 */
  adminErasedPhotos(): Promise<string[]>
  /** 최고 관리자만. 남은 사진 파일을 저장소에서 지운다. */
  adminSweepPhotos(): Promise<void>
  /** 최고 관리자만 */
  adminStats(): Promise<Stats>
  /** 최고 관리자만 */
  adminDefectPage(filter: DefectFilter, page: number): Promise<Paged<DefectView>>
  /** 시설 글과 타입 글. 승인 대기만 볼 때는 오래된 글부터, 아니면 최근 글부터 */
  adminCommonPage(filter: CommonFilter, page: number): Promise<Paged<DefectView> & QueueCounts>
  /** 최고 관리자만. 전체를 한 번에 주므로 모아서 인쇄하는 리포트에서만 쓴다. */
  adminDefects(): Promise<DefectView[]>
  /** 시설 글과 타입 글 전체. 역시 리포트에서만 쓴다. */
  adminCommon(): Promise<DefectView[]>
  adminReviewCommon(id: string, version: number, isApproved: boolean, reason: string): Promise<void>
  adminCreateContact(input: ContactInput): Promise<string>
  adminUpdateContact(id: string, input: ContactInput): Promise<void>
  /** 목록에서만 뺀다. 행은 남긴다. */
  adminDeleteContact(id: string): Promise<void>
  /** 단지에 있는 동 번호 */
  adminDongs(): Promise<number[]>
  adminUnitPage(filter: UnitFilter, page: number): Promise<Paged<UnitRow>>
  /** adminMembers처럼 이전 화면만 부른다. */
  adminUnits(): Promise<Unit[]>
  /** isWholeLine이면 같은 동 같은 라인의 모든 층에 적용한다. */
  adminSetUnitPlan(unitId: string, planType: PlanType, mirrored: boolean, isWholeLine: boolean): Promise<void>
  adminFloorplans(): Promise<FloorplanRow[]>
  /** 최고 관리자만. 기본 방향과 좌우 반전 그림(JPEG)을 함께 바꾼다. */
  adminSetFloorplan(type: PlanType, image: Blob, mirroredImage: Blob): Promise<void>
  /** 최고 관리자만. 최근 기록부터. actions는 기록에 있는 '한 일'의 종류 */
  adminLogPage(filter: LogFilter, page: number): Promise<Paged<LogEntry> & { actions: string[] }>
  /** 최고 관리자만. adminMembers처럼 이전 화면만 부른다. */
  adminLogs(): Promise<LogEntry[]>
}

export type SignUpInput = { email: string; name: string; relation: Relation; unit: UnitRequest }

export type AuthActions = {
  signIn(email: string, password: string): Promise<void>
  /** 비밀번호는 받지 않는다. 메일의 링크를 눌러 이메일의 주인임을 보인 뒤 정한다. */
  signUp(input: SignUpInput): Promise<void>
  /** 이메일 없이 신청한다. 끝나면 이 기기는 로그인된 상태가 된다. */
  quickSignUp(input: QuickInput): Promise<void>
  /** 승인된 빠른 가입 회원이 다른 기기에서 로그인한다. */
  quickSignIn(input: QuickInput): Promise<void>
  /** 인증 메일을 다시 보낸다. */
  resendEmail(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  resetPassword(email: string): Promise<void>
  /** 메일을 보내지 않는 초안에서만 있다. */
  confirmEmail?(): Promise<void>
  signOut(): Promise<void>
}
