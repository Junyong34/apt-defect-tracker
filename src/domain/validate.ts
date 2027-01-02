import { ApiError } from '../api/ApiError'
import { CONTACT_CATEGORIES, type ContactInput } from './contacts'
import {
  COMMON_PLACES,
  OLD_PARTS,
  OTHER,
  PARTS,
  PLAN_TYPES,
  SYMPTOMS,
  TRADES,
  UNIT_SPACES,
  type DefectInput,
  type PhotoRef,
  type Point,
  type Scope,
  type UnitLabel,
  type UnitRequest,
} from './types'

export const MAX_PHOTOS = 5
/** 처음 등록할 때 고르는 사진. 완료 사진을 붙일 한 자리를 남긴다. */
export const MAX_PICKED_PHOTOS = MAX_PHOTOS - 1
/** 미리 올려 두고 아직 하자에 붙이지 않은 사진. 한 사람 기준 */
export const MAX_WAITING_PHOTOS = 60
export const MAX_PHOTO_BYTES = 2_000_000
export const MAX_PLAN_BYTES = 1_000_000
export const MAX_NOTE = 1000
/** '기타'를 골랐을 때 직접 적는 부위와 증상. 제목에 들어가므로 짧게 받는다. */
export const MAX_OTHER = 30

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

/** 아직 새로 고치지 않은 이전 화면은 이 칸을 보내지 않는다. */
const otherText = (choice: string, raw: unknown, name: string) => (choice === OTHER && raw !== undefined ? text(raw, MAX_OTHER, name) : '')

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
  if (!isReal || value > today) throw new ApiError('invalid', '점검일을 다시 확인해 주세요.')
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
export function parseDefectInput(raw: unknown, scope: Scope, today: string): DefectInput {
  if (!isRecord(raw)) throw new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  const part = oneOf([...PARTS, ...OLD_PARTS], raw.part, '부위')
  const symptom = oneOf(SYMPTOMS, raw.symptom, '증상')
  const note = text(raw.note, MAX_NOTE, '설명')
  const partDetail = otherText(part, raw.partDetail, '직접 적은 부위')
  const symptomDetail = otherText(symptom, raw.symptomDetail, '직접 적은 증상')
  if (part === OTHER && !partDetail) throw new ApiError('invalid', "부위가 '기타'이면 어디인지 적어 주세요.")
  // 직접 적는 칸이 생기기 전의 글은 설명에만 적혀 있다.
  if (symptom === OTHER && !symptomDetail && !note) throw new ApiError('invalid', "증상이 '기타'이면 어떤 증상인지 적어 주세요.")
  return {
    space: oneOf<string>(scope === 'common' ? COMMON_PLACES : UNIT_SPACES, raw.space, '위치'),
    placeDetail: scope === 'common' ? text(raw.placeDetail, 60, '자세한 위치') : '',
    part,
    partDetail,
    symptom,
    symptomDetail,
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

/** tel:과 mailto: 주소가 되므로 정해진 글자만 받는다. DB의 private.parse_contact와 같다. */
export function parseContactInput(raw: unknown): ContactInput {
  if (!isRecord(raw)) throw new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  const input: ContactInput = {
    category: oneOf(CONTACT_CATEGORIES, raw.category, '분류'),
    name: text(raw.name, 40, '이름'),
    phone: text(raw.phone, 20, '전화번호'),
    company: text(raw.company, 40, '업체'),
    handles: text(raw.handles, 100, '맡는 일이나 증상'),
    place: text(raw.place, 100, '위치'),
    hours: text(raw.hours, 100, '운영 시간'),
    email: text(raw.email, 100, '이메일'),
    aliases: text(raw.aliases, 100, '다른 검색어'),
    isMain: raw.isMain === true,
  }
  if (!input.name) throw new ApiError('invalid', '이름을 적어 주세요.')
  if (!/^[0-9][0-9-]{1,18}[0-9]$/.test(input.phone)) throw new ApiError('invalid', '전화번호는 숫자와 하이픈(-)으로 적어 주세요.')
  if (input.email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$/.test(input.email)) throw new ApiError('invalid', '이메일을 다시 확인해 주세요.')
  return input
}

const easyPins = ['112233', '223344', '123321', '147258', '258369', '159357', '159753', '258456']

/** 남이 먼저 넣어 볼 만한 간편번호. DB의 private.is_weak_pin과 같아야 한다. */
export function isWeakPin(pin: string, { dong, ho }: UnitLabel): boolean {
  return (
    /^(\d)\1{5}$|^(\d\d)\2\2$|^(\d{3})\3$/.test(pin) ||
    '012345678901234'.includes(pin) ||
    '987654321098765'.includes(pin) ||
    easyPins.includes(pin) ||
    [dong, ho].some((number) => number > 99 && pin.includes(String(number)))
  )
}

export function requireReason(raw: unknown): string {
  const reason = text(raw, 200, '사유')
  if (!reason) throw new ApiError('invalid', '사유를 적어 주세요.')
  return reason
}

/** 이름이나 확장자를 믿지 않고 파일 앞부분으로 JPEG인지 확인한다. */
export async function assertJpeg(file: Blob, maxBytes = MAX_PHOTO_BYTES): Promise<void> {
  if (file.size > maxBytes) throw new ApiError('invalid', '사진 용량이 너무 큽니다.')
  const head = new Uint8Array(await new Response(file.slice(0, 3)).arrayBuffer())
  if (file.type !== 'image/jpeg' || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
    throw new ApiError('invalid', 'JPEG 사진만 올릴 수 있습니다.')
  }
}

type Size = { width: number; height: number }

/** JPEG 안에 적힌 크기를 읽는다. 브라우저 기능을 쓰지 않아 서버에서도 그대로 돌아간다. */
export async function jpegSize(file: Blob): Promise<Size> {
  const view = new DataView(await new Response(file).arrayBuffer())
  let at = 2
  while (at + 9 <= view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1)
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) {
      const size = { height: view.getUint16(at + 5), width: view.getUint16(at + 7) }
      if (size.width > 0 && size.height > 0) return size
      break
    }
    at += 2 + view.getUint16(at + 2)
  }
  throw new ApiError('invalid', '그림 크기를 읽을 수 없습니다.')
}

/**
 * 하자 위치는 도면 안의 비율로 저장한다. 두 방향의 크기가 다르거나 새 그림의 비율이 달라지면
 * 이미 찍은 표시가 다른 방으로 밀리므로 받지 않는다.
 */
export async function parsePlanImages(image: Blob, mirroredImage: Blob, current: Size | null): Promise<Size> {
  for (const file of [image, mirroredImage]) {
    if (!(file instanceof Blob)) throw new ApiError('invalid', '도면 그림 두 장이 필요합니다.')
    await assertJpeg(file, MAX_PLAN_BYTES)
  }
  const [size, mirrored] = await Promise.all([jpegSize(image), jpegSize(mirroredImage)])
  if (size.width !== mirrored.width || size.height !== mirrored.height) {
    throw new ApiError('invalid', '기본 방향과 좌우 반전 그림의 크기가 같아야 합니다.')
  }
  if (current && Math.abs((size.width * current.height) / (size.height * current.width) - 1) > 0.01) {
    throw new ApiError('invalid', '지금 도면과 가로세로 비율이 다릅니다. 이미 찍은 하자 위치가 어긋나므로 같은 범위로 자른 그림을 올려 주세요.')
  }
  return size
}
