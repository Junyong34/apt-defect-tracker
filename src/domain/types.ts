export const PLAN_TYPES = ['59A', '59B', '59C', '59D', '59E', '74A', '84A'] as const
export type PlanType = (typeof PLAN_TYPES)[number]

export const RELATIONS = ['소유자', '배우자', '가족', '세입자'] as const
export type Relation = (typeof RELATIONS)[number]
/** 빠른 가입은 관계를 묻지 않는다. 이름 칸에 있는 것이 카페 닉네임임을 관리자와 가족이 알 수 있게 이 자리에 적는다. */
export const QUICK_RELATION = '카페 닉네임'

export const PARTS = ['벽', '바닥', '천장', '문', '창', '가구', '수도·욕실', '전기·기기', '기타'] as const
/** 새로 고를 수는 없지만 이미 등록한 글에 남아 있는 부위. 그 글을 고칠 수 있게 서버는 계속 받는다. */
export const OLD_PARTS = ['설비'] as const
export type Part = (typeof PARTS)[number] | (typeof OLD_PARTS)[number]

export const SYMPTOMS = [
  '찍힘', '긁힘', '파손', '들뜸', '균열', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '누수', '물 고임', '결로·곰팡이', '기타',
] as const
export type Symptom = (typeof SYMPTOMS)[number]

/** 부위와 증상에서 이것을 고르면 직접 적는 칸이 나온다. 적은 말은 설명과 따로 저장해, 자주 나오는 말을 나중에 선택지로 올릴 수 있게 한다. */
export const OTHER = '기타'

/** 화면에서 부위마다 보여줄 증상. 고르기 쉽게 줄인 것일 뿐이라 서버는 이 짝을 검사하지 않는다. */
export const PART_SYMPTOMS: Record<Part, readonly Symptom[]> = {
  벽: ['찍힘', '긁힘', '파손', '들뜸', '균열', '오염', '틈·단차', '마감 불량', '누수', '결로·곰팡이', '기타'],
  바닥: ['찍힘', '긁힘', '파손', '들뜸', '균열', '오염', '틈·단차', '마감 불량', '누수', '물 고임', '기타'],
  천장: ['찍힘', '긁힘', '파손', '들뜸', '균열', '오염', '틈·단차', '마감 불량', '누수', '결로·곰팡이', '기타'],
  문: ['찍힘', '긁힘', '파손', '들뜸', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '결로·곰팡이', '기타'],
  창: ['찍힘', '긁힘', '파손', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '누수', '결로·곰팡이', '기타'],
  가구: ['찍힘', '긁힘', '파손', '들뜸', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '결로·곰팡이', '기타'],
  '수도·욕실': ['긁힘', '파손', '균열', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '누수', '물 고임', '기타'],
  '전기·기기': ['찍힘', '긁힘', '파손', '오염', '틈·단차', '흔들림·빠짐', '작동 불량', '기타'],
  기타: SYMPTOMS,
  설비: SYMPTOMS,
}

/** 부위에 맞는 공종만 보여준다. 입주민이 모르면 비워 둔다. */
export const TRADES: Record<Part, readonly string[]> = {
  벽: ['도배', '도장', '타일', '줄눈', '코킹', '마감판', '걸레받이·몰딩', '전기'],
  바닥: ['마루', '타일', '줄눈', '코킹'],
  천장: ['도배', '도장', '마감판', '걸레받이·몰딩', '전기', '설비'],
  문: ['문', '창호', '유리', '도장', '코킹'],
  창: ['문', '창호', '유리', '도장', '코킹'],
  가구: ['가구', '코킹'],
  '수도·욕실': ['설비', '코킹'],
  '전기·기기': ['전기', '설비'],
  기타: ['도배', '도장', '타일', '줄눈', '코킹', '마감판', '걸레받이·몰딩', '유리', '마루', '문', '창호', '가구', '전기', '설비'],
  설비: ['설비', '전기', '코킹'],
}

/** 세대 안의 공간. 7개 타입에 나오는 이름을 모두 모았다. 도면에 방 위치가 있으면 그 방만, 없으면 이 목록을 보여준다. */
export const UNIT_SPACES = [
  '현관', '현관창고', '복도', '거실', '주방/식당', '냉장고장', '침실1', '침실2', '침실3', '알파룸', '알파룸1', '알파룸2', '드레스룸', '파우더룸', '팬트리',
  '다용도실', '욕실1', '욕실2', '발코니', '발코니(주방)', '발코니(침실1)', '실외기실',
] as const

export const COMMON_PLACES = ['주차장', '엘리베이터', '계단·복도', '외벽', '조경', '기타'] as const

export type Status = 'open' | 'doing' | 'done'
export type Review = 'pending' | 'approved' | 'rejected'
/** unit: 세대 안, common: 아파트 시설, type: 같은 평면 타입끼리 나누는 세대 안 하자 */
export type Scope = 'unit' | 'common' | 'type'

/** 사진과 도면 위의 위치. 크기와 무관하게 0~1 비율로 저장한다. */
export type Point = { x: number; y: number }
export type PhotoKind = 'far' | 'near' | 'done'
export type PhotoRef = { id: string; kind: PhotoKind; mark: Point | null }

export type DefectInput = {
  space: string
  /** 공용부에서만 쓰는 동·층 설명 */
  placeDetail: string
  part: Part
  /** 부위가 '기타'일 때 직접 적은 말. 아니면 빈 문자열 */
  partDetail: string
  symptom: Symptom
  /** 증상이 '기타'일 때 직접 적은 말. 이 칸이 생기기 전의 글은 '기타'여도 비어 있다. */
  symptomDetail: string
  /** 빈 문자열이면 '잘 모름' */
  trade: string
  note: string
  foundOn: string
  pin: Point | null
  photos: PhotoRef[]
}

export type Defect = DefectInput & {
  id: string
  scope: Scope
  /** 호수마다(시설은 전체, 타입 글은 타입마다) 1번부터 붙고 바뀌지 않는다. */
  no: number
  /** 타입 글에서는 글쓴이의 호수. 같은 집을 두 번 세지 않는 데만 쓰고 화면에는 내려보내지 않는다. */
  unitId: string | null
  /** 완전 삭제한 회원이 가족에게 남긴 글은 null */
  authorUid: string | null
  /** 타입 글을 볼 수 있는 평면 타입. 나머지는 null */
  planType: PlanType | null
  /** 같은 하자가 있다고 표시한 호수. 화면에는 세대 수만 내려보낸다. */
  sameUnitIds: string[]
  status: Status
  /** 시설과 타입 글만 승인이 필요하다. 세대 글은 null */
  review: Review | null
  reviewReason: string
  version: number
  createdOn: string
  updatedOn: string
  doneOn: string | null
  /** 지운 날. 글과 사진은 실제로 지우지 않고 이 표시만 남긴다(완전 삭제를 요청받은 회원의 것만 실제로 지운다). 표시가 있으면 목록, 상세, 사진 어디에도 나오지 않는다. */
  deletedOn: string | null
}

export type UnitLabel = { dong: number; ho: number }
export type Unit = UnitLabel & { id: string; planType: PlanType | null; mirrored: boolean; /** 거짓이면 방향은 배치도를 보고 한 추정이다. */ isOrientationChecked: boolean }

/** 화면으로 내려가는 하자. 작성자 계정 정보는 담지 않는다. */
export type DefectView = Omit<Defect, 'authorUid' | 'unitId' | 'sameUnitIds'> & {
  unit: Unit | null
  isMine: boolean
  canEdit: boolean
  canSetStatus: boolean
  canDelete: boolean
  /** 같은 하자가 있는 세대 수(글쓴이 포함). 타입 글이 아니면 0 */
  households: number
  isMarkedSame: boolean
  canMarkSame: boolean
}

export type Approval = 'pending' | 'approved' | 'rejected' | 'suspended'
/** resident: 일반, admin: 회원 승인과 공용부 관리, superAdmin: 모든 세대 하자 조회와 관리자 지정까지. admin과 superAdmin은 여러 명일 수 있다. */
export type Role = 'resident' | 'admin' | 'superAdmin'
export type UnitRequest = UnitLabel & { planType: PlanType | null; mirrored: boolean | null }

/** 빠른 가입에서 적는 것 전부. 신청과 로그인이 같다. */
export type QuickInput = UnitLabel & { nickname: string; pin: string }

export type Member = {
  uid: string
  /** 빠른 가입은 이메일을 받지 않는다. */
  email: string | null
  /** 빠른 가입의 신청번호. 이메일로 가입했으면 null */
  quickCode: string | null
  name: string
  relation: Relation | typeof QUICK_RELATION
  role: Role
  approval: Approval
  emailVerified: boolean
  unitId: string | null
  unitRequest: UnitRequest | null
  /** 반려나 정지 사유 */
  reason: string
  requestedOn: string
}

export type Room = { name: string; rects: [number, number, number, number][] }
export type Floorplan = {
  type: string
  width: number
  height: number
  /** 여백과 치수선을 뺀 표시 범위 [x, y, 너비, 높이] */
  view: [number, number, number, number]
  rooms: Room[]
  image: string | null
  mirroredImage: string | null
}

export type LogEntry = {
  id: string
  at: string
  actor: string
  action: string
  target: string
  /** 회원에게 한 일이면 그 회원. 회원 화면에서 이력을 모아 보는 데 쓴다. */
  targetUid: string | null
  reason: string
}
