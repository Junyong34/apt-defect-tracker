// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PART_SYMPTOMS, PARTS, SYMPTOMS } from './types'
import { assertJpeg, MAX_NOTE, MAX_PHOTO_BYTES, MAX_PHOTOS, parseDefectInput, parseUnitRequest, requireReason } from './validate'

const today = '2026-12-31'
const valid = {
  space: '거실',
  placeDetail: '',
  part: '벽',
  partDetail: '',
  symptom: '긁힘',
  symptomDetail: '',
  trade: '도배',
  note: '',
  foundOn: today,
  pin: { x: 0.5, y: 0.5 },
  photos: [],
}
const parse = (extra: object = {}, scope: 'unit' | 'common' = 'unit') => parseDefectInput({ ...valid, ...extra }, scope, today)
const invalid = expect.objectContaining({ code: 'invalid' })
const photo = (id: string, extra: object = {}) => ({ id, kind: 'far', mark: null, ...extra })

describe('하자 입력', () => {
  it('허용한 항목만 남기고 섞여 온 값은 버린다', () => {
    const injected = { unitId: 'unit-2', authorUid: 'x', status: 'done', review: 'approved', no: 1, version: 99, createdOn: '2000-01-01', id: 'x' }
    expect(Object.keys(parse(injected)).sort()).toEqual(Object.keys(valid).sort())
  })

  it('사진과 좌표 안에 섞여 온 값도 버린다', () => {
    const result = parse({ pin: { x: 0, y: 1, z: 2 }, photos: [photo('p', { url: 'https://evil.example', mark: { x: 0, y: 0, z: 1 } })] })
    expect(result.pin).toEqual({ x: 0, y: 1 })
    expect(result.photos).toEqual([{ id: 'p', kind: 'far', mark: { x: 0, y: 0 } }])
  })

  it.each([
    ['객체가 아님', null],
    ['배열', []],
    ['문자열', 'x'],
  ])('%s은 거절한다', (_name, raw) => {
    expect(() => parseDefectInput(raw, 'unit', today)).toThrow(invalid)
  })

  it("새로 고를 수 없는 '설비'도 이미 등록한 글을 고칠 수 있게 받는다", () => {
    expect(parse({ part: '설비', trade: '전기' })).toMatchObject({ part: '설비', trade: '전기' })
    expect(PARTS).not.toContain('설비')
  })

  it('부위마다 보여주는 증상을 합치면 모든 증상이 나온다', () => {
    expect(new Set(PARTS.flatMap((part) => PART_SYMPTOMS[part]))).toEqual(new Set(SYMPTOMS))
  })

  it.each<[string, object]>([
    ['목록에 없는 공간', { space: '남의 집' }],
    ['없는 부위', { part: '__proto__' }],
    ['없는 증상', { symptom: 'x' }],
    ['부위에 맞지 않는 공종', { trade: '마루' }],
    ['문자열이 아닌 설명', { note: { $ne: '' } }],
    ['너무 긴 설명', { note: '가'.repeat(MAX_NOTE + 1) }],
    ['설명 없는 기타', { symptom: '기타', note: '  ' }],
    ['어디인지 적지 않은 기타', { part: '기타', partDetail: '  ' }],
    ['미래의 발견일', { foundOn: '2027-01-01' }],
    ['없는 날짜', { foundOn: '2026-02-30' }],
    ['날짜 뒤에 붙은 글자', { foundOn: "2026-12-01' OR 1=1" }],
    ['도면 밖 좌표', { pin: { x: 1.01, y: 0 } }],
    ['음수 좌표', { pin: { x: -0.1, y: 0 } }],
    ['NaN 좌표', { pin: { x: Number.NaN, y: 0 } }],
    ['문자열 좌표', { pin: { x: '0', y: 0 } }],
    ['너무 많은 사진', { photos: Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => photo(`${i}`)) }],
    ['같은 사진 두 번', { photos: [photo('p'), photo('p')] }],
    ['없는 사진 종류', { photos: [photo('p', { kind: 'secret' })] }],
    ['문자열이 아닌 사진 id', { photos: [photo('p', { id: { a: 1 } })] }],
  ])('%s은(는) 거절한다', (_name, extra) => {
    expect(() => parse(extra)).toThrow(invalid)
  })

  it('공용부 글에는 세대 도면 위치를 남기지 않는다', () => {
    expect(parse({ space: '주차장', placeDetail: '지하 1층' }, 'common')).toMatchObject({ pin: null, placeDetail: '지하 1층' })
    expect(() => parse({}, 'common')).toThrow(invalid)
  })
})

describe('동·호수 신청', () => {
  const request = { dong: 101, ho: 1203, planType: '74A', mirrored: null }
  it('역할이나 승인 상태를 섞어 보내도 버린다', () => {
    expect(parseUnitRequest({ ...request, role: 'admin', approval: 'approved', unitId: 'unit-1' })).toEqual(request)
  })
  it.each([{ dong: '101' }, { dong: 0 }, { ho: -1 }, { ho: 1.5 }, { ho: 10_000 }, { dong: Infinity }, { planType: '99Z' }])('%o은 거절한다', (extra) => {
    expect(() => parseUnitRequest({ ...request, ...extra })).toThrow(invalid)
  })
})

it.each([undefined, '', '   ', 1, '가'.repeat(201)])('사유로 %o은 받지 않는다', (reason) => {
  expect(() => requireReason(reason)).toThrow(invalid)
})

describe('사진 파일', () => {
  const jpegHead = [0xff, 0xd8, 0xff]
  const file = (bytes: number[], type = 'image/jpeg', size = bytes.length) => {
    const data = new Uint8Array(size)
    data.set(bytes)
    return new Blob([data], { type })
  }
  it('JPEG은 통과한다', async () => {
    await expect(assertJpeg(file(jpegHead))).resolves.toBeUndefined()
  })
  it.each([
    ['JPEG이라고 속인 HTML', file([...new TextEncoder().encode('<script>')])],
    ['JPEG이라고 속인 PNG', file([0x89, 0x50, 0x4e, 0x47])],
    ['종류가 SVG인 파일', file(jpegHead, 'image/svg+xml')],
    ['빈 파일', file([])],
    ['너무 큰 파일', file(jpegHead, 'image/jpeg', MAX_PHOTO_BYTES + 1)],
  ])('%s은 거절한다', async (_name, blob) => {
    await expect(assertJpeg(blob)).rejects.toEqual(invalid)
  })
})
