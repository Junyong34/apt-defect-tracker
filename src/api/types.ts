import type {
  DefectInput,
  DefectView,
  Floorplan,
  LogEntry,
  Member,
  PlanType,
  Status,
  Unit,
  UnitRequest,
} from '../domain/types'

export type Me = Omit<Member, 'unitId'> & { unit: Unit | null }
export type MemberRow = Me & {
  /** 신청한 호수에 이미 승인된 사람. 관리자가 가짜 가족을 걸러내는 근거다. */
  sameUnitNames: string[]
}
export type Summary = {
  waitingMembers: number
  waitingCommon: number
  unit: Record<Status, number>
  common: Record<Status, number>
  photoBytes: number
}
export type FloorplanRow = { type: PlanType; plan: Floorplan | null }

/** 화면이 쓰는 유일한 데이터 통로. 권한은 이 인터페이스를 구현하는 쪽에서 검사한다. */
export type Api = {
  me(): Promise<Me>
  setMyPlan(choice: Pick<UnitRequest, 'planType' | 'mirrored'>): Promise<void>
  /** 가입 신청, 반려 뒤 다시 신청, 호수 변경 신청 */
  requestUnit(request: UnitRequest): Promise<void>
  floorplan(type: PlanType): Promise<Floorplan | null>

  household(): Promise<string[]>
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
  setDefectStatus(id: string, status: Status, donePhotoId?: string): Promise<void>
  uploadPhoto(file: Blob): Promise<string>
  photoUrl(id: string): Promise<string>

  adminSummary(): Promise<Summary>
  adminMembers(): Promise<MemberRow[]>
  adminApproveMember(uid: string): Promise<void>
  adminRejectMember(uid: string, reason: string): Promise<void>
  adminSuspendMember(uid: string, reason: string): Promise<void>
  adminRestoreMember(uid: string): Promise<void>
  adminMoveOutMember(uid: string, reason: string): Promise<void>
  adminDefects(): Promise<DefectView[]>
  /** 시설 글과 타입 글 */
  adminCommon(): Promise<DefectView[]>
  adminReviewCommon(id: string, version: number, isApproved: boolean, reason: string): Promise<void>
  adminUnits(): Promise<Unit[]>
  adminSetUnitPlan(unitId: string, planType: PlanType, mirrored: boolean): Promise<void>
  adminFloorplans(): Promise<FloorplanRow[]>
  adminLogs(): Promise<LogEntry[]>
}

export type SignUpInput = { email: string; password: string; name: string; relation: Member['relation']; unit: UnitRequest }

export type AuthActions = {
  signIn(email: string, password: string): Promise<void>
  signUp(input: SignUpInput): Promise<void>
  resetPassword(email: string): Promise<void>
  confirmEmail(): Promise<void>
  signOut(): Promise<void>
}
