import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { input } from '../../src/api/defectContract'
import { code } from '../../src/api/memberContract'
import { describePhotoContract } from '../../src/api/photoContract'
import { MAX_PHOTO_BYTES } from '../../src/domain/validate'
import type { PhotoBucket } from '../../worker/index'
import { bucket, closeAll, createWorld, jpeg, local, send, sql } from './local'

describePhotoContract('실제 DB와 사진 Worker', createWorld)
afterAll(closeAll)

let world: Awaited<ReturnType<typeof createWorld>>
beforeEach(async () => {
  world = await createWorld()
})
type Person = Parameters<typeof world.token>[0]

const auth = (who: Person) => ({ Authorization: `Bearer ${world.token(who)}` })
const post = (who: Person, body: Blob = jpeg(), headers: object = {}, path = '/api/photos') => send(path, { method: 'POST', body, headers: { ...auth(who), ...headers } })
const countPhotos = async () => (await sql`select from private.photos`).length
const ref = (id: string, extra: object = {}) => ({ id, kind: 'far' as const, mark: null, ...extra })
/** 화면을 거치지 않고 DB 함수를 직접 부른다. */
const rpc = async (who: Person, name: string, args: object) => {
  const { data, error } = await world.client(who).rpc(name, args)
  return { data: data as unknown, code: error?.code }
}

describe('사진 Worker', () => {
  it('올린 파일이 그대로 저장되고, 볼 수 있는 사람만 같은 내용을 받는다', async () => {
    const file = jpeg(5000)
    const { id } = (await (await post('residentA', file)).json()) as { id: string }
    expect(await sql`select bytes, is_stored from private.photos where id = ${id}`).toMatchObject([{ bytes: 5000, is_stored: true }])
    const response = await send(`/api/photos/${id}`, { headers: auth('residentA') })
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(await file.arrayBuffer()))
    expect((await send(`/api/photos/${id}`, { headers: auth('spouseA') })).status).toBe(404)
  })
  it('사진과 오류 응답은 캐시에 남지 않고, 다른 형식으로 읽히거나 다른 사이트에 실리지 않는다', async () => {
    const answers = [
      await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentA') }),
      await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentB') }),
      await send(`/api/photos/${world.ids.photoA}`),
      await send('/api/none', { headers: auth('superAdmin') }),
      await post('residentA'),
    ]
    expect(answers.map((answer) => answer.status)).toEqual([200, 404, 401, 404, 201])
    for (const { headers } of answers) {
      expect(headers.get('Cache-Control')).toBe('private, no-store')
      expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(headers.get('X-Robots-Tag')).toContain('noindex')
      expect(headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin')
      expect(headers.get('Content-Security-Policy')).toContain("default-src 'none'")
      expect([...headers.keys()].filter((name) => name.startsWith('access-control'))).toEqual([])
    }
    expect(answers[0].headers.get('Content-Type')).toBe('image/jpeg')
  })
  it('없는 사진, 남의 사진, 이상한 id에 똑같이 답한다', async () => {
    const answer = async (id: string) => {
      const response = await send(`/api/photos/${id}`, { headers: auth('residentB') })
      return [response.status, await response.text()]
    }
    const [mine, none, odd] = await Promise.all([world.ids.photoA, crypto.randomUUID(), 'x'].map(answer))
    expect(mine[0]).toBe(404)
    expect(none).toEqual(mine)
    expect(odd).toEqual(mine)
  })
  it.each([
    ['GET', '/api/'], ['GET', '/api/photos'], ['GET', '/api/photos/'], ['GET', '/api/photos/a/b'], ['GET', '/api/photos/..%2Funits'], ['GET', '/api/photos/%00'], ['GET', '/api/admin'], ['GET', '/api/erased-photos'], ['DELETE', '/api/erased-photos'], ['POST', '/api/erased-photos/x'],
    ['POST', '/api/photos/x'], ['PUT', '/api/photos'], ['DELETE', '/api/photos/x'], ['PATCH', '/api/photos/x'], ['OPTIONS', '/api/photos'], ['HEAD', '/api/photos/x'],
  ])('등록하지 않은 주소와 방식은 최고 관리자도 404: %s %s', async (method, path) => {
    expect((await send(path, { method, headers: auth('superAdmin') })).status).toBe(404)
  })
  it('토큰이 없거나 위조됐거나 쿠키로 보낸 요청은 401', async () => {
    const [head, , signature] = world.token('superAdmin').split('.')
    const claims = Buffer.from(JSON.stringify({ sub: world.uid.superAdmin, role: 'authenticated' })).toString('base64url')
    const before = await countPhotos()
    const tries: Record<string, string>[] = [
      {},
      { Authorization: 'Bearer x' },
      { Authorization: `Basic ${world.token('residentA')}` },
      { Authorization: `Bearer ${head}.${claims}.${signature}` },
      { Authorization: `Bearer ${local.PUBLISHABLE_KEY}` },
      { Cookie: `sb-access-token=${world.token('residentA')}` },
    ]
    for (const headers of tries) {
      expect((await send(`/api/photos/${world.ids.photoA}`, { headers })).status).toBe(401)
      expect((await send('/api/photos', { method: 'POST', body: jpeg(), headers })).status).toBe(401)
    }
    expect(await countPhotos()).toBe(before)
  })
  it.each([
    { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'none' }, { Origin: 'https://evil.example' }, { Origin: 'null' },
    { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://site.example' },
  ] as Record<string, string>[])('다른 사이트에서 보낸 요청은 토큰이 있어도 403: %o', async (headers) => {
    const before = await countPhotos()
    expect((await post('residentA', jpeg(), headers)).status).toBe(403)
    expect((await send(`/api/photos/${world.ids.photoA}`, { headers: { ...auth('residentA'), ...headers } })).status).toBe(403)
    expect(await countPhotos()).toBe(before)
  })
  it('같은 사이트의 요청은 통과한다', async () => {
    expect((await post('residentA', jpeg(), { 'Sec-Fetch-Site': 'same-origin', Origin: 'https://site.example' })).status).toBe(201)
    expect((await post('residentA', jpeg(), { Origin: 'https://site.example' })).status).toBe(201)
  })
  it('너무 크거나, 크기를 숨기거나, JPEG이 아니면 DB와 저장소에 닿기 전에 끊는다', async () => {
    const put = vi.fn<PhotoBucket['put']>()
    const before = await countPhotos()
    const tries: [Blob, Record<string, string>, number][] = [
      [jpeg(MAX_PHOTO_BYTES + 1), {}, 413],
      [jpeg(), { 'Content-Length': '99999999999' }, 413],
      [jpeg(), { 'Content-Length': '' }, 411],
      [jpeg(), { 'Content-Length': '-1' }, 411],
      // 크기를 작게 속여도 읽은 뒤 다시 잰다.
      [jpeg(MAX_PHOTO_BYTES + 1), { 'Content-Length': '10' }, 400],
      [new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' }), {}, 400],
      [new Blob([await jpeg().arrayBuffer()], { type: 'text/html' }), {}, 400],
      [new Blob([], { type: 'image/jpeg' }), {}, 400],
    ]
    for (const [body, headers, status] of tries) {
      const response = await send('/api/photos', { method: 'POST', body, headers: { ...auth('residentA'), ...headers } }, { PHOTOS: { ...bucket, put } })
      expect(response.status).toBe(status)
    }
    expect(put).not.toHaveBeenCalled()
    expect(await countPhotos()).toBe(before)
  })
  it('DB가 거절하면 저장소를 건드리지 않는다', async () => {
    const [put, get] = [vi.fn<PhotoBucket['put']>(), vi.fn<PhotoBucket['get']>()]
    const on = { PHOTOS: { ...bucket, put, get } }
    for (const who of ['pending', 'rejected', 'suspended', 'suspendedAdmin', 'unverified'] as const) {
      expect((await send('/api/photos', { method: 'POST', body: jpeg(), headers: auth(who) }, on)).status).toBe(403)
      expect((await send(`/api/photos/${world.ids.photoA}`, { headers: auth(who) }, on)).status).toBe(403)
    }
    expect((await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentB') }, on)).status).toBe(404)
    expect(put).not.toHaveBeenCalled()
    expect(get).not.toHaveBeenCalled()
  })
  it('저장소나 DB가 고장 나면 503이고, 오류와 로그에 토큰, id, 내부 내용이 나오지 않는다', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}))
    const broken = () => Promise.reject(new Error('secret internal detail'))
    const answers = [
      await send('/api/photos', { method: 'POST', body: jpeg(), headers: auth('residentA') }, { PHOTOS: { put: broken, get: broken, delete: broken } }),
      await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentA') }, { PHOTOS: { put: broken, get: broken, delete: broken } }),
      await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentA') }, { VITE_SUPABASE_URL: 'http://127.0.0.1:9' }),
      await send(`/api/photos/${world.ids.photoA}`, { headers: auth('residentA') }, { VITE_SUPABASE_URL: `${local.API_URL}/none` }),
    ]
    for (const answer of answers) {
      expect(answer.status).toBe(503)
      expect(await answer.json()).toEqual({ code: 'PT503', message: '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' })
    }
    for (const log of logs) {
      expect(log).not.toHaveBeenCalled()
      log.mockRestore()
    }
  })
  it('파일 저장에 실패한 사진은 목록에 나오지 않고 글에 붙일 수 없지만 용량에는 들어간다', async () => {
    const broken = () => Promise.reject(new Error('고장'))
    const { photoBytes } = await world.as('superAdmin').adminStats()
    await send('/api/photos?waiting=1', { method: 'POST', body: jpeg(100), headers: auth('residentA') }, { PHOTOS: { put: broken, get: broken, delete: broken } })
    const [{ id }] = await sql`select id from private.photos where not is_stored`
    expect(await world.as('residentA').listWaitingPhotos()).toEqual([])
    await expect(world.as('residentA').createDefect(input({ photos: [ref(id)] }))).rejects.toEqual(code('invalid'))
    await expect(world.as('residentA').photoUrl(id)).rejects.toEqual(code('not_found'))
    expect((await world.as('superAdmin').adminStats()).photoBytes).toBe(photoBytes + 100)
  })
  it('Worker에는 비밀 키도, 기록 남기기도, 버킷 공개 설정도 없고, 파일은 저장에 실패했거나 DB가 지웠다고 한 것만 지운다', () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, '../..', path), 'utf8')
    const source = read('worker/index.ts')
    expect(source).not.toMatch(/SECRET|service_role|sb_secret|console\./i)
    expect(source.match(/\.delete\(.*\)/g)).toEqual(['.delete([keyOf(id)])', '.delete(batch.map(keyOf))'])
    expect(read('wrangler.jsonc')).not.toMatch(/sb_|eyJ|"vars"|r2\.dev"/)
  })
})

describe('DB 함수를 직접 부를 때', () => {
  it('남의 사진을 다 올린 것으로 바꾸지 못하고, 크기를 속여도 범위를 벗어나지 못한다', async () => {
    const { data: id } = await rpc('residentA', 'begin_photo', { bytes: 10, is_waiting: true })
    for (const who of ['spouseA', 'residentB', 'superAdmin'] as const) expect((await rpc(who, 'finish_photo', { target: id })).code).toBe('PT404')
    expect((await rpc('residentA', 'finish_photo', { target: id })).code).toBeUndefined()
    expect((await rpc('residentA', 'finish_photo', { target: id })).code).toBe('PT404')
    for (const bytes of [0, -1, MAX_PHOTO_BYTES + 1, null]) expect((await rpc('residentA', 'begin_photo', { bytes, is_waiting: false })).code).toBe('PT400')
    // 파일 없이 만든 줄이라 열어도 나오는 것이 없다.
    expect((await send(`/api/photos/${id as string}`, { headers: auth('residentA') })).status).toBe(404)
  })
  it('사진 칸에 이상한 값을 넣으면 거절하고 SQL을 드러내지 않는다', async () => {
    const a = world.as('residentA')
    const { photoA, defectA } = world.ids
    const odd = [
      null, {}, 'x', [null], ['x'], [{}], [ref('x')], [ref("' or true --")], [ref(photoA, { kind: 'secret' })], [ref(photoA), ref(photoA)], [ref(photoA), ref(photoA.toUpperCase())],
      [ref(photoA, { mark: {} })], [ref(photoA, { mark: { x: 2, y: 0 } })], [ref(photoA, { mark: { x: '0', y: 0 } })], Array.from({ length: 6 }, () => ref(crypto.randomUUID())),
    ]
    for (const photos of odd) {
      const { data, error } = await world.client('residentA').rpc('update_defect', { target: defectA, input: { ...input(), photos } })
      expect([data, error?.code, JSON.stringify(photos)]).toEqual([null, 'PT400', JSON.stringify(photos)])
      expect(error?.message).not.toMatch(/private|select|uuid/i)
    }
    expect((await a.getDefect(defectA)).photos).toEqual([ref(photoA)])
  })
  it('사진과 함께 온 다른 값은 버리고, 동그라미 위치는 남긴다', async () => {
    const a = world.as('residentA')
    const id = await a.uploadPhoto(jpeg())
    const made = await a.createDefect(input({ photos: [ref(id, { mark: { x: 0.25, y: 1, z: 1 }, url: 'https://evil.example' })] }))
    expect((await a.getDefect(made)).photos).toEqual([{ id, kind: 'far', mark: { x: 0.25, y: 1 } }])
  })
  it('같은 사진을 두 글에 동시에 붙이면 하나만 된다', async () => {
    const a = world.as('residentA')
    const id = await a.uploadPhoto(jpeg())
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => a.createDefect(input({ photos: [ref(id)] }))))
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
  })
  it('가족이 붙인 사진은 다른 가족이 고쳐도 남고, 완료 사진은 5장까지만 붙는다', async () => {
    const spouse = world.as('spouseA')
    const { defectA, photoA } = world.ids
    const mine = await spouse.uploadPhoto(jpeg())
    await spouse.updateDefect(defectA, input({ photos: [ref(photoA), ref(mine)] }))
    const done = await spouse.uploadPhoto(jpeg())
    await spouse.setDefectStatus(defectA, 'done', done)
    expect((await spouse.getDefect(defectA)).photos).toEqual([ref(photoA), ref(mine), { id: done, kind: 'done', mark: null }])
    const more = await Promise.all([1, 2, 3].map(() => spouse.uploadPhoto(jpeg())))
    for (const id of more.slice(0, 2)) await spouse.setDefectStatus(defectA, 'done', id)
    await expect(spouse.setDefectStatus(defectA, 'done', more[2])).rejects.toEqual(code('invalid'))
  })
  it('DB에서 직접 지우거나 주인, 크기, 붙은 글을 바꾸려 해도 막힌다', async () => {
    const id = world.ids.photoA
    await expect(sql`delete from private.photos where id = ${id}`).rejects.toThrow('지우지 않습니다')
    await expect(sql`update private.photos set owner_uid = ${world.uid.residentB} where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.photos set bytes = 1 where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.photos set defect_id = ${world.ids.defectB} where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.photos set defect_id = null where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
  })
})

describe('한도', () => {
  const fill = (who: Person, count: number, bytes: number, at = 'now()') =>
    sql`insert into private.photos (owner_uid, bytes, is_waiting, is_stored, created_at) select ${world.uid[who]}, ${bytes}, false, true, ${sql.unsafe(at)} from generate_series(1, ${count})`

  it('9GB에 닿으면 새 사진만 막고, 글 등록과 있던 사진 보기는 된다', async () => {
    await fill('residentB', 4499, 2_000_000, "now() - interval '2 days'")
    const [{ used }] = await sql`select sum(bytes)::float8 as used from private.photos`
    await fill('residentB', 1, 9_000_000_000 - used - 10, "now() - interval '2 days'")
    // 한꺼번에 보내도 남은 10바이트에 4바이트 사진 두 장만 들어간다.
    const answers = await Promise.all((['residentA', 'spouseA', 'neighbor', 'admin', 'superAdmin'] as Person[]).map((who) => post(who)))
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 201, 409, 409, 409])
    await expect(world.as('superAdmin').adminStats()).resolves.toMatchObject({ photoBytes: 8_999_999_998 })
    await expect(world.as('residentA').createDefect(input())).resolves.toBeTruthy()
    await expect(world.as('residentA').photoUrl(world.ids.photoA)).resolves.toBeTruthy()
  })
  it('한 사람은 모두 합쳐 500MB까지만 올리고, 다른 사람은 막지 않는다', async () => {
    await fill('residentA', 250, 1_999_999, "now() - interval '2 days'")
    // 자료에 있던 사진 두 장(8바이트)을 빼면 242바이트가 남는다.
    expect((await post('residentA', jpeg(243))).status).toBe(409)
    expect((await post('residentA', jpeg(242))).status).toBe(201)
    expect((await post('spouseA')).status).toBe(201)
  })
  it('한 사람이 짧은 시간에 너무 많이 올리면 429이고, 다른 사람은 막지 않는다', async () => {
    await fill('residentA', 147, 1)
    const answers = await Promise.all(Array.from({ length: 4 }, () => post('residentA')))
    // 자료에 있던 A의 사진 두 장도 센다.
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 429, 429, 429])
    expect((await post('spouseA')).status).toBe(201)
  })
  it('하루 300장을 넘기지 못한다', async () => {
    await fill('spouseA', 300, 1, "now() - interval '3 hours'")
    expect((await post('spouseA')).status).toBe(429)
  })
  it('한꺼번에 보내도 미리 올려 두는 사진은 60장을 넘지 않는다', async () => {
    await sql`insert into private.photos (owner_uid, bytes, is_waiting, is_stored) select ${world.uid.spouseA}, 1, true, true from generate_series(1, 58)`
    const answers = await Promise.all(Array.from({ length: 5 }, () => post('spouseA', jpeg(), {}, '/api/photos?waiting=1')))
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 201, 409, 409, 409])
  })
})
