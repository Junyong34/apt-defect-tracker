import type { Contact, ContactCategory } from '../domain/contacts'
import type { GuideSection } from '../domain/moveInGuide'
import { QUICK_RELATION, type Defect, type DefectInput, type Floorplan, type LogEntry, type Member, type Part, type PhotoKind, type PlanType, type Symptom, type Unit } from '../domain/types'
import { demoFloorplan } from './floorplans'
import { drawPhoto } from './photos'

export type StoredPhoto = { id: string; ownerUid: string | null; defectId: string | null; /** 미리 올려 두고 하자를 정하지 않은 사진 */ isWaiting?: boolean; url: string }
export type DemoDb = {
  members: Member[]
  units: Unit[]
  defects: Defect[]
  photos: StoredPhoto[]
  logs: LogEntry[]
  contacts: Contact[]
  moveInGuide: GuideSection[]
  /** 관리자가 새로 올린 도면. 없는 타입은 원래 도면을 쓴다. */
  floorplans: Partial<Record<PlanType, Floorplan>>
}

/** 사람, 동·호수, 하자는 모두 지어낸 것이다. */
export const demoUids = {
  residentA: 'u-a',
  spouseA: 'u-a2',
  residentB: 'u-b',
  pending: 'u-pending',
  newcomer: 'u-new',
  quick: 'u-quick',
  rejected: 'u-rejected',
  suspended: 'u-suspended',
  otherType: 'u-d',
  admin: 'u-admin',
  superAdmin: 'u-super',
} as const

export function createDemoDb(): DemoDb {
  const db: DemoDb = { members: [], units: [], defects: [], photos: [], logs: [], contacts: [], moveInGuide: [], floorplans: {} }

  db.units = [
    { id: 'unit-1', dong: 101, ho: 1203, planType: '74A', mirrored: false, isOrientationChecked: true },
    { id: 'unit-2', dong: 101, ho: 1204, planType: '74A', mirrored: true, isOrientationChecked: true },
    { id: 'unit-3', dong: 102, ho: 705, planType: '74A', mirrored: false, isOrientationChecked: true },
    { id: 'unit-5', dong: 104, ho: 502, planType: '59A', mirrored: false, isOrientationChecked: true },
    { id: 'unit-6', dong: 101, ho: 1301, planType: '74A', mirrored: true, isOrientationChecked: false },
    { id: 'unit-7', dong: 105, ho: 1101, planType: '84A', mirrored: false, isOrientationChecked: false },
    { id: 'unit-4', dong: 103, ho: 302, planType: null, mirrored: false, isOrientationChecked: true },
  ]

  const member = (uid: string, name: string, extra: Partial<Member>): Member => ({
    uid,
    name,
    email: `${uid.slice(2)}@example.com`,
    quickCode: null,
    relation: '소유자',
    role: 'resident',
    approval: 'approved',
    emailVerified: true,
    unitId: null,
    unitRequest: null,
    reason: '',
    requestedOn: '2026-12-20',
    ...extra,
  })
  db.members = [
    member(demoUids.residentA, '김하늘', { unitId: 'unit-1', requestedOn: '2026-12-03' }),
    member(demoUids.spouseA, '이바다', { unitId: 'unit-1', relation: '배우자', requestedOn: '2026-12-05' }),
    member(demoUids.residentB, '박도윤', { unitId: 'unit-2', requestedOn: '2026-12-08' }),
    member('u-c', '송은채', { unitId: 'unit-3', relation: '세입자', requestedOn: '2026-12-11' }),
    member(demoUids.otherType, '오세린', { unitId: 'unit-5', requestedOn: '2026-12-12' }),
    member(demoUids.pending, '최서연', {
      approval: 'pending',
      requestedOn: '2026-12-29',
      unitRequest: { dong: 101, ho: 1301, planType: '74A', mirrored: false },
    }),
    member(demoUids.newcomer, '문가온', {
      approval: 'pending',
      requestedOn: '2026-12-31',
      unitRequest: { dong: 101, ho: 1301, planType: '74A', mirrored: null },
    }),
    member('u-pending2', '강민재', {
      approval: 'pending',
      relation: '가족',
      requestedOn: '2026-12-30',
      unitRequest: { dong: 101, ho: 1203, planType: '59A', mirrored: null },
    }),
    member(demoUids.quick, '별빛맘', {
      approval: 'pending',
      email: null,
      quickCode: '4827',
      relation: QUICK_RELATION,
      requestedOn: '2026-12-31',
      unitRequest: { dong: 102, ho: 705, planType: '74A', mirrored: null },
    }),
    member(demoUids.rejected, '정우진', {
      approval: 'rejected',
      reason: '입주자 명부에서 이름을 찾지 못했습니다. 동·호수를 확인해 다시 신청해 주세요.',
      requestedOn: '2026-12-18',
      unitRequest: { dong: 105, ho: 1101, planType: null, mirrored: null },
    }),
    member(demoUids.suspended, '한지우', {
      approval: 'suspended',
      reason: '이사 여부 확인이 필요합니다.',
      unitId: 'unit-4',
      requestedOn: '2026-12-10',
    }),
    member(demoUids.admin, '윤지호', { role: 'admin', requestedOn: '2026-11-30' }),
    member(demoUids.superAdmin, '배시우', { role: 'superAdmin', requestedOn: '2026-11-28' }),
  ]

  const rooms = demoFloorplan('74A')!
  const pinIn = (space: string, dx: number, dy: number) => {
    const room = rooms.rooms.find((r) => r.name === space)
    if (!room) return null
    const [x0, y0, x1, y1] = room.rects[0]
    return { x: (x0 + (x1 - x0) * dx) / rooms.width, y: (y0 + (y1 - y0) * dy) / rooms.height }
  }

  type Seed = [space: string, part: Part, symptom: Symptom, trade: string, note: string, dates: [string, string, string?], pin?: [number, number], extra?: Partial<Defect>]
  const add = (scope: Defect['scope'], unitId: string | null, authorUid: string, no: number, seed: Seed) => {
    const [space, part, symptom, trade, note, [createdOn, updatedOn, doneOn], pin, extra] = seed
    const id = `${scope === 'unit' ? unitId : scope === 'type' ? `type-${extra?.planType}` : 'common'}-${no}`
    const kinds: PhotoKind[] = doneOn ? ['far', 'near', 'done'] : ['far', 'near']
    const photos: DefectInput['photos'] = kinds.map((kind) => ({
      id: `photo-${id}-${kind}`,
      kind,
      mark: kind === 'done' ? null : { x: 0.5, y: 0.5 },
    }))
    for (const photo of photos) {
      db.photos.push({ id: photo.id, ownerUid: authorUid, defectId: id, url: drawPhoto(part, symptom, photo.kind) })
    }
    db.defects.push({
      id,
      scope,
      no,
      unitId,
      authorUid,
      planType: null,
      sameUnitIds: [],
      space,
      placeDetail: '',
      part,
      partDetail: '',
      symptom,
      symptomDetail: '',
      trade,
      note,
      foundOn: createdOn,
      pin: pin ? pinIn(space, ...pin) : null,
      photos,
      status: doneOn ? 'done' : 'open',
      review: scope === 'unit' ? null : 'approved',
      reviewReason: '',
      version: 1,
      createdOn,
      updatedOn,
      doneOn: doneOn ?? null,
      deletedOn: null,
      ...extra,
    })
  }

  const unitA: Seed[] = [
    ['현관', '벽', '긁힘', '도장', '신발장 옆 벽 페인트가 길게 긁혀 있음', ['2026-12-04', '2026-12-04'], [0.25, 0.4]],
    ['욕실1', '바닥', '틈·단차', '줄눈', '세면대 아래 줄눈이 비어 물이 고임', ['2026-12-04', '2026-12-12'], [0.6, 0.45], { status: 'doing' }],
    ['거실', '벽', '들뜸', '도배', '창가 쪽 이음매가 손바닥만큼 떠 있음', ['2026-12-04', '2026-12-04'], [0.9, 0.82]],
    ['주방/식당', '가구', '작동 불량', '가구', '싱크대 두 번째 서랍이 끝까지 닫히지 않음', ['2026-12-05', '2026-12-18', '2026-12-18'], [0.4, 0.15]],
    ['침실1', '창', '작동 불량', '창호', '손잡이가 뻑뻑해 잠기지 않음', ['2026-12-05', '2026-12-15'], [0.35, 0.9], { status: 'doing' }],
    ['침실3', '바닥', '찍힘', '마루', '문 앞 마루 한 장이 파여 있음', ['2026-12-09', '2026-12-09'], [0.7, 0.2]],
    ['발코니(주방)', '천장', '누수', '', '비 온 다음 날 천장에 물 자국이 생김', ['2026-12-21', '2026-12-28'], [0.45, 0.3]],
    ['욕실2', '전기·기기', '작동 불량', '설비', '환풍기를 켜면 떨리는 소리가 남', ['2026-12-10', '2026-12-22', '2026-12-22'], [0.3, 0.7]],
  ]
  unitA.forEach((seed, i) => add('unit', 'unit-1', i === 2 ? demoUids.spouseA : demoUids.residentA, i + 1, seed))

  // 사진이 네 장인 하자. 리포트와 도면에서 "더 있음"을 볼 수 있다.
  const withMore = db.defects.find((d) => d.id === 'unit-1-5')!
  for (const id of ['photo-unit-1-5-near-2', 'photo-unit-1-5-near-3']) {
    withMore.photos.push({ id, kind: 'near', mark: null })
    db.photos.push({ id, ownerUid: withMore.authorUid, defectId: withMore.id, url: drawPhoto(withMore.part, withMore.symptom, 'near') })
  }

  const unitB: Seed[] = [
    ['거실', '바닥', '긁힘', '마루', '소파 자리 마루가 긁혀 있음', ['2026-12-09', '2026-12-09'], [0.3, 0.7]],
    ['침실2', '문', '틈·단차', '문', '문을 닫아도 위쪽이 벌어짐', ['2026-12-13', '2026-12-13'], [0.75, 0.08]],
  ]
  unitB.forEach((seed, i) => add('unit', 'unit-2', demoUids.residentB, i + 1, seed))
  add('unit', 'unit-3', 'u-c', 1, ['침실1', '천장', '균열', '도장', '조명 옆에 실금이 있음', ['2026-12-14', '2026-12-14'], [0.5, 0.5]])

  const waiting: [Part, Symptom, PhotoKind][] = [['벽', '균열', 'far'], ['벽', '균열', 'near'], ['바닥', '찍힘', 'far'], ['바닥', '찍힘', 'near'], ['문', '긁힘', 'far'], ['문', '긁힘', 'near'], ['천장', '누수', 'near']]
  waiting.forEach(([part, symptom, kind], i) => {
    db.photos.push({ id: `waiting-${i + 1}`, ownerUid: demoUids.residentA, defectId: null, isWaiting: true, url: drawPhoto(part, symptom, kind) })
  })

  const common: [string, string, Seed][] = [
    ['지하 1층 A구역 기둥 옆', demoUids.residentB, ['주차장', '바닥', '누수', '', '비가 오면 물이 고여 미끄러움', ['2026-12-10', '2026-12-16'], undefined, { status: 'doing' }]],
    ['101동 1~2호 라인', demoUids.residentA, ['엘리베이터', '문', '긁힘', '도장', '안쪽 문에 깊게 긁힌 자국', ['2026-12-12', '2026-12-12']]],
    ['102동 3층 계단참', 'u-c', ['계단·복도', '벽', '균열', '', '창문 아래로 금이 길게 이어짐', ['2026-12-15', '2026-12-26', '2026-12-26']]],
    ['103동 앞 화단', demoUids.residentA, ['조경', '전기·기기', '작동 불량', '전기', '보행로 조명 세 개가 켜지지 않음', ['2026-12-27', '2026-12-27'], undefined, { review: 'pending' }]],
    ['101동 출입구 위', demoUids.residentB, ['외벽', '벽', '들뜸', '', '외벽 타일이 들떠 떨어질 것 같음', ['2026-12-30', '2026-12-30'], undefined, { review: 'pending' }]],
    ['지하 2층', demoUids.residentA, ['주차장', '벽', '오염', '', '벽에 낙서가 있음', ['2026-12-11', '2026-12-13'], undefined, { review: 'rejected', reviewReason: '하자가 아니라 훼손이어서 관리사무소에 전달했습니다.' }]],
  ]
  common.forEach(([placeDetail, uid, seed], i) => {
    seed[7] = { ...seed[7], placeDetail }
    add('common', null, uid, i + 1, seed)
  })

  // 세대 수를 보여주려고 없는 호수 id도 섞었다.
  const others = (count: number) => Array.from({ length: count }, (_, i) => `sample-${i}`)
  const type = (unitId: string, uid: string, no: number, seed: Seed, extra: Partial<Defect> = {}) => {
    seed[7] = { planType: '74A', ...extra }
    add('type', unitId, uid, no, seed)
  }
  type('unit-2', demoUids.residentB, 1, ['거실', '벽', '들뜸', '도배', '창가 쪽 벽지 이음매가 떠요. 다른 집도 그런가요?', ['2026-12-11', '2026-12-11'], [0.88, 0.8]], { sameUnitIds: ['unit-3', ...others(5)] })
  type('unit-3', 'u-c', 2, ['발코니(주방)', '천장', '누수', '', '비 온 다음 날 천장 모서리가 젖어 있어요', ['2026-12-22', '2026-12-22'], [0.6, 0.25]], { sameUnitIds: others(2) })
  type('unit-1', demoUids.residentA, 3, ['욕실1', '바닥', '틈·단차', '줄눈', '세면대 아래에 물이 고여요', ['2026-12-14', '2026-12-14'], [0.5, 0.5]], { sameUnitIds: others(3) })
  type('unit-3', 'u-c', 4, ['침실1', '창', '작동 불량', '창호', '창문 손잡이가 끝까지 안 돌아가요', ['2026-12-30', '2026-12-30'], [0.35, 0.9]], { review: 'pending' })
  type('unit-5', demoUids.otherType, 1, ['거실', '바닥', '찍힘', '마루', '입주 전부터 마루가 찍혀 있어요', ['2026-12-15', '2026-12-15']], { planType: '59A' })

  const contact = (category: ContactCategory, name: string, phone: string, extra: Partial<Contact> = {}) =>
    db.contacts.push({ id: `contact-${db.contacts.length + 1}`, category, name, phone, company: '', handles: '', place: '', hours: '', email: '', aliases: '', isMain: false, ...extra })
  contact('단지 생활', '하자센터', '1670-5662', { handles: '세대 하자', place: '경로당', hours: '평일·주말 09:00–16:00', isMain: true })
  contact('단지 생활', '관리사무소', '032-555-0747', { handles: '관리비예치금 · 관리비', hours: '평일 09:00–18:00 / 주말·공휴일 09:00–16:00', email: 'office@example.com', aliases: '관리실 관리센터', isMain: true })
  contact('AS 콜센터', '후드 · 빨래건조대', '1644-0806', { company: '하츠', handles: '렌지 작동 불량 · 화면 램프만', aliases: '렌지후드' })
  contact('AS 콜센터', '렌지후드', '02-6746-3424', { company: '알텍이시스', handles: '모터 불량 · 렌지 흡입 불량 · 소음 건만' })
  contact('AS 콜센터', '월패드', '1599-8866', { company: '㈜코맥스', aliases: '인터폰 비디오폰' })
  contact('공공기관', '계양구청', '032-551-5701', { place: '인천시 계양구 계산새로 88' })

  // 실제 안내문은 저장소에 두지 않는다. 아래는 지어낸 내용이다.
  const guide = (chapter: string, title: string, pages: string, body: string[], aliases = '') =>
    db.moveInGuide.push({ no: db.moveInGuide.length + 1, chapter, title, pages, body: body.join('\n'), aliases })
  guide('입주 준비', '이사 예약', '2', ['이사시간 | 09:00~12:00, 13:00~16:00', '사다리차를 쓸지 미리 정해 주세요.', '예약은 선착순입니다.'], '승강기 엘리베이터')
  guide('입주 준비', '구비서류', '3, 4', ['## 본인이 올 때', '계약서와 신분증', '## 가족이 올 때', '위임장과 가족관계증명서'], '준비물')
  guide('이사와 공사', '사다리차 이용', '5', ['저층은 사다리차를 못 쓸 수 있습니다.', '101동 | 1~4층은 사다리차를 쓸 수 없습니다.', '102동 | 1~3층은 사다리차를 쓸 수 없습니다.', '사다리차를 부르기 전에 관리사무소에 확인해 주세요.'])
  guide('이사와 공사', '도시가스 연결', '6', ['가상도시가스 | 02-000-1234', '설치비용은 입주자가 냅니다.'])
  guide('이사와 공사', '소파 버리기', '', ['관리사무소에 문의해 주세요.'])

  db.logs = [
    { id: 'log-4', at: '2026-12-18 10:12', actor: '윤지호', action: '신청 반려', target: '정우진 (105동 1101호)', targetUid: demoUids.rejected, reason: '입주자 명부에서 이름을 찾지 못함' },
    { id: 'log-3', at: '2026-12-16 09:40', actor: '윤지호', action: '일시 정지', target: '한지우 (103동 302호)', targetUid: demoUids.suspended, reason: '이사 여부 확인 필요' },
    { id: 'log-2', at: '2026-12-13 14:05', actor: '윤지호', action: '공용부 글 반려', target: '공용부 6번', targetUid: null, reason: '하자가 아니라 훼손' },
    { id: 'log-1', at: '2026-12-08 11:20', actor: '윤지호', action: '가입 승인', target: '박도윤 (101동 1204호)', targetUid: demoUids.residentB, reason: '' },
  ]
  return db
}

/** .env.local의 VITE_DEV_SESSION으로 처음 볼 사람을 고른다. */
export function initialViewer(value: string | undefined): string | null {
  if (value === 'pending') return demoUids.pending
  if (value === 'admin') return demoUids.admin
  if (value === 'superAdmin') return demoUids.superAdmin
  if (value === 'signedOut') return null
  return demoUids.residentA
}
