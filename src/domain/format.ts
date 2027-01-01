import { OTHER } from './types'
import type { Approval, DefectInput, Member, PhotoKind, Review, Role, Status, UnitLabel } from './types'

export const statusLabel: Record<Status, string> = { open: '미처리', doing: '처리 중', done: '완료' }
export const isStatus = (value: string | null): value is Status => value === 'open' || value === 'doing' || value === 'done'
export const photoKindLabel: Record<PhotoKind, string> = { far: '멀리서', near: '가까이', done: '완료 후' }
export const reviewLabel: Record<Review, string> = { pending: '승인 대기', approved: '공개 중', rejected: '반려' }
export const roleLabel: Record<Role, string> = { superAdmin: '최고 관리자', admin: '관리자', resident: '일반' }
export const approvalLabel: Record<Approval, string> = {
  pending: '승인 대기',
  approved: '승인',
  rejected: '반려',
  suspended: '정지',
}

/** 이름 아래에 적어 사람을 구분하는 값 */
export const contactOf = ({ email, quickCode }: Pick<Member, 'email' | 'quickCode'>) => (quickCode ? `빠른 가입 · 신청번호 ${quickCode}` : (email ?? ''))

export const unitName = (unit: UnitLabel) => `${unit.dong}동 ${unit.ho}호`
/** 1203호와 1103호처럼 위아래로 이어진 호수는 평면이 같다. */
export const lineOf = (unit: UnitLabel) => unit.ho % 100
export const orientationLabel = (mirrored: boolean | null) => (mirrored === null ? '방향 모름' : mirrored ? '좌우 반전' : '기본 방향')
/** '기타'를 골랐으면 직접 적은 말로 보여준다. */
export const partName = (d: Pick<DefectInput, 'part' | 'partDetail'>) => (d.part === OTHER && d.partDetail) || d.part
export const symptomName = (d: Pick<DefectInput, 'symptom' | 'symptomDetail'>) => (d.symptom === OTHER && d.symptomDetail) || d.symptom
export const defectTitle = (d: Pick<DefectInput, 'space' | 'part' | 'partDetail' | 'symptom' | 'symptomDetail'>) => `${d.space} ${partName(d)} ${symptomName(d)}`
export const shortDate = (iso: string | null) => (iso ? iso.replaceAll('-', '.') : '-')

/** 한국 시간 기준 오늘(YYYY-MM-DD) */
export const todayInSeoul = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
