import { ApiError } from '../api/ApiError'
import {
  COMMON_PLACES,
  PARTS,
  PLAN_TYPES,
  SYMPTOMS,
  TRADES,
  type DefectInput,
  type PhotoRef,
  type Point,
  type Scope,
  type UnitRequest,
} from './types'

export const MAX_PHOTOS = 5
export const MAX_PHOTO_BYTES = 2_000_000
export const MAX_NOTE = 1000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function text(value: unknown, max: number, name: string): string {
  if (typeof value !== 'string') throw new ApiError('invalid', `${name} 값이 올바르지 않습니다.`)
  const trimmed = value.trim()
  if (trimmed.length > max) throw new ApiError('invalid', `${name}은(는) ${max}자까지 쓸 수 있습니다.`)
  return trimmed
}

function oneOf<T extends string>(options: readonly T[], value: unknown, name: string): T {
  const found = options.find((option) => option === value)
  if (!found) throw new ApiError('invalid', `${name}을(를) 선택해 주세요.`)
  return found
}

function point(value: unknown): Point | null {
  if (value === null || value === undefined) return null
  const inRange = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 1
  if (!isRecord(value) || !inRange(value.x) || !inRange(value.y)) {
    throw new ApiError('invalid', '표시 위치가 올바르지 않습니다.')
  }
  return { x: value.x, y: value.y }
}

function date(value: unknown, today: string): string {
  const isReal =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value)
  if (!isReal || value > today) throw new ApiError('invalid', '발견일을 다시 확인해 주세요.')
  return value
}

function photos(value: unknown): PhotoRef[] {
  if (!Array.isArray(value) || value.length > MAX_PHOTOS) {
    throw new ApiError('invalid', `사진은 ${MAX_PHOTOS}장까지 올릴 수 있습니다.`)
  }
  const refs = value.map((item: unknown): PhotoRef => {
    if (!isRecord(item) || typeof item.id !== 'string') throw new ApiError('invalid', '사진이 올바르지 않습니다.')
    return { id: item.id, kind: oneOf(['far', 'near', 'done'], item.kind, '사진 종류'), mark: point(item.mark) }
  })
  if (new Set(refs.map((ref) => ref.id)).size !== refs.length) throw new ApiError('invalid', '같은 사진이 두 번 들어 있습니다.')
  return refs
}

/**
 * 허용한 항목만 골라 새 객체를 만든다. 요청에 섞여 온 호수, 작성자, 상태,
 * 등록일 같은 값은 여기서 버려진다.
 */
export function parseDefectInput(raw: unknown, scope: Scope, spaces: readonly string[], today: string): DefectInput {
  if (!isRecord(raw)) throw new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  const part = oneOf(PARTS, raw.part, '부위')
  const symptom = oneOf(SYMPTOMS, raw.symptom, '증상')
  const note = text(raw.note, MAX_NOTE, '설명')
  if (symptom === '기타' && !note) throw new ApiError('invalid', "증상이 '기타'이면 설명을 적어 주세요.")
  return {
    space: oneOf(scope === 'common' ? COMMON_PLACES : spaces, raw.space, '위치'),
    placeDetail: scope === 'common' ? text(raw.placeDetail, 60, '자세한 위치') : '',
    part,
    symptom,
    trade: raw.trade === '' ? '' : oneOf(TRADES[part], raw.trade, '공종'),
    note,
    foundOn: date(raw.foundOn, today),
    pin: scope === 'common' ? null : point(raw.pin),
    photos: photos(raw.photos),
  }
}

export function parseUnitRequest(raw: unknown): UnitRequest {
  if (!isRecord(raw)) throw new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  const whole = (value: unknown, max: number): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max
  if (!whole(raw.dong, 9999) || !whole(raw.ho, 9999)) throw new ApiError('invalid', '동과 호를 숫자로 적어 주세요.')
  return {
    dong: raw.dong,
    ho: raw.ho,
    planType: raw.planType === null ? null : oneOf(PLAN_TYPES, raw.planType, '평면 타입'),
    mirrored: typeof raw.mirrored === 'boolean' ? raw.mirrored : null,
  }
}

export function requireReason(raw: unknown): string {
  const reason = text(raw, 200, '사유')
  if (!reason) throw new ApiError('invalid', '사유를 적어 주세요.')
  return reason
}

/** 이름이나 확장자를 믿지 않고 파일 앞부분으로 JPEG인지 확인한다. */
export async function assertJpeg(file: Blob): Promise<void> {
  if (file.size > MAX_PHOTO_BYTES) throw new ApiError('invalid', '사진 용량이 너무 큽니다.')
  const head = new Uint8Array(await new Response(file.slice(0, 3)).arrayBuffer())
  if (file.type !== 'image/jpeg' || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
    throw new ApiError('invalid', 'JPEG 사진만 올릴 수 있습니다.')
  }
}
