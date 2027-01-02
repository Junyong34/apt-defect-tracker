import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSupabaseApi } from '../../src/api/supabaseApi'
import { dump, restore } from '../../scripts/backup/database'
import { parseTarget } from '../../scripts/backup/mac'
import { expired, fileName, interval, isDue, isOverdue, parseDays } from '../../scripts/backup/schedule'
import { approve } from '../../src/api/memberContract'
import { createSupabaseAuth } from '../../src/api/supabaseAuth'
import { createWorld, device, newAccount, PASSWORD, send, sql } from './local'

const APP_TABLES = ['units', 'members', 'logs', 'defects', 'defect_changes', 'floorplans', 'photos', 'erased_photos', 'quick_accounts', 'quick_devices', 'contacts', 'move_in_guide'].map((name) => `private.${name}`)
const EMPTIED = [...APP_TABLES, 'private.quick_tries']
const TABLES = ['auth.users', 'auth.identities', ...APP_TABLES]
const TRICKY = '따옴표 \' " 역슬래시 \\. \\N 탭\t줄\r\n바꿈 \u2028 😀'

const contents = async () =>
  Object.fromEntries(await Promise.all(TABLES.map(async (table) => [table, (await sql`select t::text as row from ${sql(table)} t order by 1`).map(({ row }) => row)] as const)))
const wipe = () =>
  sql.begin(async (tx) => {
    await tx`truncate ${tx(EMPTIED)}`
    await tx`delete from auth.users`
  })

describe('백업과 복구', () => {
  let folder: string
  let file: string
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'backup-'))
    file = join(folder, 'a.gz')
  })
  afterAll(() => rm(folder, { recursive: true, force: true }))

  it('모두 지운 뒤 되돌리면 내용이 같고, 전에 쓰던 비밀번호로 로그인해 자기 글을 본다', async () => {
    const world = await createWorld()
    await newAccount(TRICKY)
    const [{ email }] = await sql`select email from auth.users where id = ${world.uid.residentA}`
    await sql`update private.defects set note = ${TRICKY} where id = ${world.ids.defectA}`
    const quick = { dong: 101, ho: 1203, nickname: '별빛맘', pin: '730518' }
    const phone = device()
    await createSupabaseAuth(phone, 'http://localhost:5173').quickSignUp(quick)
    await approve(world.as('admin'), (await createSupabaseApi(phone).me()).uid)
    await sql`insert into private.erased_photos (id) values (gen_random_uuid())`
    const before = await contents()
    for (const table of TABLES.filter((name) => name !== 'private.logs')) expect(before[table], table).not.toHaveLength(0)

    const counts = await dump(sql, file)
    expect(counts).toEqual(Object.fromEntries(TABLES.map((table) => [table, before[table].length])))
    expect((await stat(file)).mode & 0o777).toBe(0o600)

    await wipe()
    // 새로 만든 DB에는 처음 연락처가 들어 있다. 백업의 것으로 바뀌어야 한다.
    await sql`insert into private.contacts (category, name, phone) values ('기타', '처음 연락처', '119')`
    expect(await restore(sql, file)).toEqual(counts)
    expect(await contents()).toEqual(before)
    // 로그인 상태는 백업하지 않는다. 전에 받은 토큰은 쓸 수 없고 다시 로그인해야 한다.
    await expect(world.as('residentA').getDefect(world.ids.defectA)).rejects.toMatchObject({ code: 'unauthenticated' })
    const client = device()
    expect((await client.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull()
    expect((await createSupabaseApi(client, { send }).getDefect(world.ids.defectA)).note).toBe(TRICKY)

    const again = device()
    await createSupabaseAuth(again, 'http://localhost:5173').quickSignIn(quick)
    await expect(createSupabaseApi(again).me()).resolves.toMatchObject({ name: '별빛맘', approval: 'approved' })

    // 복구한 뒤에도 새 기록의 번호가 겹치지 않고, 꺼 두었던 트리거가 다시 돈다.
    await sql`update private.defects set note = '복구 뒤' where id = ${world.ids.defectA}`
    expect(await sql`select from private.defect_changes`).toHaveLength(before['private.defect_changes'].length + 1)
    await expect(sql`delete from private.defects`).rejects.toThrow()
  })

  it('내용이 있는 DB는 덮어쓰지 않는다', async () => {
    const before = await contents()
    await expect(restore(sql, file)).rejects.toThrow('이미 내용이 있습니다')
    expect(await contents()).toEqual(before)
  })

  it('중간에 끊기거나 한 줄이 빠진 파일은 거절한다', async () => {
    const bytes = await readFile(file)
    const text = gunzipSync(bytes)
    const lines = text.toString().split('\n')
    lines.splice(lines.findIndex((line) => line.includes('"units"')) + 1, 1)
    const broken = { cut: bytes.subarray(0, bytes.length / 2), noEnd: gzipSync(text.subarray(0, text.lastIndexOf('\n', text.length - 2) + 1)), lost: gzipSync(lines.join('\n')) }
    await wipe()
    for (const [name, data] of Object.entries(broken)) {
      await writeFile(join(folder, name), data)
      await expect(restore(sql, join(folder, name)), name).rejects.toThrow()
    }
    expect(await sql`select from auth.users`).toHaveLength(0)
    await restore(sql, file)
  })
})

describe('백업 일정', () => {
  const start = new Date(2027, 0, 5, 9)
  const on = (month: number, day: number, hour = 9) => new Date(2027, month - 1, day, hour)

  it('처음 3개월은 매일, 그다음은 7일마다 한다', () => {
    expect(interval(start, on(4, 4))).toBe(1)
    expect(interval(start, on(4, 5))).toBe(7)
    expect(isDue([], start, start)).toBe(true)
    expect(isDue([fileName(on(1, 6, 1))], start, on(1, 6, 23))).toBe(false)
    expect(isDue([fileName(on(1, 6, 23))], start, on(1, 7, 0))).toBe(true)
    expect(isDue([fileName(on(5, 1))], start, on(5, 7))).toBe(false)
    expect(isDue([fileName(on(5, 1))], start, on(5, 8))).toBe(true)
  })
  it('예정일을 이틀 넘기면 알린다', () => {
    expect(isOverdue([fileName(on(1, 6))], start, on(1, 8))).toBe(false)
    expect(isOverdue([fileName(on(1, 6))], start, on(1, 9))).toBe(true)
    expect(isOverdue([fileName(on(5, 1))], start, on(5, 9))).toBe(false)
    expect(isOverdue([fileName(on(5, 1))], start, on(5, 10))).toBe(true)
  })
  it('35일이 지난 백업만 지우고, 최근 5개와 다른 파일은 남긴다', () => {
    const daily = Array.from({ length: 50 }, (_, day) => fileName(on(1, 5 + day)))
    const gone = expired([...daily, '메모.txt'], on(2, 23))
    expect(gone).toHaveLength(14)
    expect(gone).toContain(fileName(on(1, 18)))
    expect(gone).not.toContain(fileName(on(1, 19)))
    expect(expired(daily.slice(0, 5), on(12, 1))).toEqual([])
  })
  it('기간을 정해 지울 때도 최근 5개는 남기고, 잘못 적은 일수는 거절한다', () => {
    const daily = Array.from({ length: 20 }, (_, day) => fileName(on(1, 5 + day)))
    expect(expired(daily, on(1, 24), 14)).toEqual([fileName(on(1, 9)), fileName(on(1, 8)), fileName(on(1, 7)), fileName(on(1, 6)), fileName(on(1, 5))])
    expect(expired(daily, on(1, 24), 1)).toHaveLength(15)
    expect(parseDays('14')).toBe(14)
    for (const typed of ['', '0', '-3', '1.5', '14일']) expect(() => parseDays(typed), typed).toThrow('숫자')
  })
})

it('Supabase의 Session pooler 주소만 받고 비밀번호 자리는 버린다', () => {
  const target = { host: 'aws-1-ap-northeast-2.pooler.supabase.com', port: 5432, user: 'postgres.abc', database: 'postgres' }
  expect(parseTarget(`postgresql://postgres.abc:[YOUR-PASSWORD]@${target.host}:5432/postgres`)).toEqual(target)
  expect(parseTarget(`postgresql://postgres.abc:p@ss:w/d@${target.host}:5432/postgres`)).toEqual(target)
  expect(() => parseTarget(`postgresql://postgres.abc:x@${target.host}:6543/postgres`)).toThrow('Session pooler')
  expect(() => parseTarget('postgresql://postgres:x@evil.example:5432/postgres')).toThrow('Supabase')
})
