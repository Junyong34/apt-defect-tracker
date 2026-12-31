import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { commonInput, input } from '../../src/api/defectContract'
import { describeEraseContract, eraseRules } from '../../src/api/eraseContract'
import { approve, code, type Who } from '../../src/api/memberContract'
import { createSupabaseApi } from '../../src/api/supabaseApi'
import { createSupabaseAuth } from '../../src/api/supabaseAuth'
import type { QuickInput } from '../../src/domain/types'
import type { PhotoBucket } from '../../worker/index'
import { PASSWORD, bucket, closeAll, createWorld, device, jpeg, send, sql } from './local'

describeEraseContract('실제 Supabase', createWorld)
afterAll(closeAll)

let world: Awaited<ReturnType<typeof createWorld>>
beforeEach(async () => {
  world = await createWorld()
})
type Person = Exclude<Who, 'signedOut'>

const auth = (who: Person) => ({ Authorization: `Bearer ${world.token(who)}` })
const sweep = (who: Person, on: Parameters<typeof send>[2] = {}, init: RequestInit = {}) => send('/api/erased-photos', { method: 'POST', headers: auth(who), ...init }, on)
const boss = () => world.as('superAdmin')
const eraseUid = async (uid: string, keepShared: boolean | null = null) => {
  const { name } = (await boss().adminMembers()).find((m) => m.uid === uid)!
  await boss().adminEraseMember(uid, name, await boss().adminErasePreview(uid), keepShared)
}
const erase = async (who: Who, keepShared: boolean | null = null) => {
  await boss().adminSuspendMember(world.uid[who], '삭제 요청')
  await eraseUid(world.uid[who], keepShared)
}
const files = async () => (await (bucket as unknown as { list(): Promise<{ objects: { key: string }[] }> }).list()).objects.map(({ key }) => key)
/** 앱과 로그인의 모든 표에서 이 글자가 들어 있는 표. 표가 늘어도 빠지지 않게 이름을 적지 않는다. */
const tablesWith = async (words: string[]) => {
  const tables = await sql`select n.nspname as schema, c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('private', 'auth', 'public')`
  const found = await Promise.all(tables.map(async ({ schema, name }) => {
    const [{ hit }] = await sql`select exists (select from ${sql(schema)}.${sql(name)} t where t::text ilike any (${words.map((word) => `%${word}%`)})) as hit`
    return hit ? `${schema}.${name}` : null
  }))
  return found.filter((name) => name !== null).sort()
}

const mine: QuickInput = { dong: 101, ho: 1204, nickname: '지울사람', pin: '730518' }
const phone = async (extra: Partial<QuickInput> = {}, action: 'quickSignUp' | 'quickSignIn' = 'quickSignUp') => {
  const client = device()
  await createSupabaseAuth(client, 'http://localhost:5173')[action]({ ...mine, ...extra })
  return createSupabaseApi(client, { send })
}
const accountsOf = async () => (await sql`select id from auth.users`).length

describe('남는 것이 없는지', () => {
  it('이메일 회원: 관리자였던 사람까지, 어느 표에도 uid, 이메일, 이름, 글 내용이 남지 않는다', async () => {
    const { residentB: uid } = world.uid
    const [{ email }] = await sql`select email from auth.users where id = ${uid}`
    const b = world.as('residentB')
    await sql`update private.members set name = '유일한이름' where uid = ${uid}`
    await sql`insert into auth.audit_log_entries (id, payload) values (gen_random_uuid(), ${sql.json({ actor_id: uid, actor_username: email })})`
    await sql`insert into auth.flow_state (id, user_id, provider_type, authentication_method) values (gen_random_uuid(), ${uid}, 'email', 'recovery')`
    // 관리자로 일한 기록, 고치고 지우고 되살린 기록, 붙이지 않은 사진
    await boss().adminSetRole(uid, 'admin', '유일한이름 님이 동대표')
    await b.adminReviewCommon(world.ids.commonPending, 1, true, '')
    await boss().adminSetRole(uid, 'resident', '임기 끝')
    await b.updateDefect(world.ids.defectB, input({ note: '유일한내용' }))
    await b.updateDefect(world.ids.defectB, input({ note: '고친 내용' }))
    await b.deleteDefect(world.ids.defectB)
    const loose = await b.uploadPhoto(jpeg(), true)
    const words = [uid, email, '유일한이름', '유일한내용', world.ids.defectB, world.ids.photoB, loose]
    expect((await tablesWith(words)).length).toBeGreaterThan(8)

    await erase('residentB')
    expect(await tablesWith(words)).toEqual(['private.erased_photos'])
    expect(JSON.stringify(await boss().adminLogs())).not.toContain('101동 1204호')
    await boss().adminSweepPhotos()
    expect(await tablesWith(words)).toEqual([])
    const kept = await files()
    for (const id of [world.ids.photoB, world.ids.typePhoto, loose]) expect(kept).not.toContain(`photos/${id}`)
    expect(kept).toContain(`photos/${world.ids.photoA}`)
  })

  it('가족에게 글을 남겨도 누가 올리고 지웠는지는 남지 않는다', async () => {
    const [a, spouse] = [world.as('residentA'), world.as('spouseA')]
    const theirs = await spouse.createDefect(input({ note: '배우자의 글' }))
    await a.updateDefect(theirs, input({ note: '함께 고침' }))
    await a.deleteDefect(theirs)
    await a.restoreDefect(theirs)
    await a.deleteDefect(theirs)
    const changes = async () => (await sql`select id from private.defect_changes where defect_id in ${sql([theirs, world.ids.defectA])}`).length
    const before = await changes()
    await erase('residentA', true)
    expect(await tablesWith([world.uid.residentA])).toEqual([])
    expect(await changes()).toBe(before)
    expect(await sql`select deleted_at is not null as gone, deleted_by from private.defects where id = ${theirs}`).toMatchObject([{ gone: true, deleted_by: null }])
    await spouse.restoreDefect(theirs)
    await expect(spouse.getDefect(theirs)).resolves.toMatchObject({ note: '함께 고침' })
  })

  it("'우리 집도 있어요'는 그 집에 남은 회원이 없을 때만 지운다", async () => {
    const marked = async () => (await sql`select cardinality(same_unit_ids) as count from private.defects where id = ${world.ids.typeByB}`)[0].count
    await world.as('residentA').markSame(world.ids.typeByB, true)
    await erase('residentA', true)
    expect(await marked()).toBe(1)
    await erase('spouseA')
    expect(await marked()).toBe(0)
  })

  it('빠른 가입 회원: 여러 기기와 번호를 바꾼 신청까지 지우고, 가족의 기기는 그대로다', async () => {
    const before = await accountsOf()
    const first = await phone()
    const { uid, quickCode } = await first.me()
    await approve(world.as('admin'), uid)
    const second = await phone({}, 'quickSignIn')
    const son = await phone({ nickname: '아들', pin: '604193' })
    await approve(world.as('admin'), (await son.me()).uid)
    const again = await phone({ pin: '604194' })
    const { uid: merged } = await again.me()
    await approve(world.as('admin'), merged)
    await expect(again.me()).resolves.toMatchObject({ uid })
    await expect(phone({ pin: '999998' }, 'quickSignIn')).rejects.toBeTruthy()
    const words = [uid, merged, mine.nickname, `"${quickCode}"`]
    // 합쳐진 신청은 따로 지울 수 없다.
    await expect(boss().adminErasePreview(merged)).rejects.toEqual(code('not_found'))

    await boss().adminSuspendMember(uid, '삭제 요청')
    await eraseUid(uid)
    expect(await tablesWith(words)).toEqual([])
    for (const api of [first, second, again]) await expect(api.me()).rejects.toBeTruthy()
    await expect(phone({ pin: '604194' }, 'quickSignIn')).rejects.toBeTruthy()
    await expect(son.listDefects()).resolves.toHaveLength(1)
    // 아들 기기 하나와, 틀린 번호와 지운 뒤의 로그인 때 만들어진 연결 없는 익명 계정들만 남는다.
    expect(await sql`select from private.quick_accounts`).toHaveLength(1)
    expect(await accountsOf()).toBeLessThanOrEqual(before + 4)
    // 같은 닉네임으로 새로 신청할 수 있다.
    await expect((await phone()).me()).resolves.toMatchObject({ approval: 'pending' })
  })

  it('다른 사람의 신청에 쓰였던 기기를 쓰던 회원을 지워도 그 신청은 남는다', async () => {
    const member = await phone()
    const { uid } = await member.me()
    await approve(world.as('admin'), uid)
    const shared = device()
    const login = createSupabaseAuth(shared, 'http://localhost:5173')
    await login.quickSignUp({ ...mine, nickname: '손님', pin: '604193' })
    const guest = (await createSupabaseApi(shared).me()).uid
    expect((await shared.rpc('quick_login', { ...mine })).data).toBe('ok')
    await boss().adminSuspendMember(uid, '삭제 요청')
    await eraseUid(uid)
    expect((await boss().adminMembers()).map((m) => m.uid)).toContain(guest)
    await expect(createSupabaseApi(shared).me()).rejects.toEqual(code('forbidden'))
  })

  it('승인되지 않은 신청도 지우고, 지운 사람은 같은 비밀번호로 들어오지 못한다', async () => {
    const [{ email }] = await sql`select email from auth.users where id = ${world.uid.pending}`
    await eraseUid(world.uid.pending)
    expect(await tablesWith([world.uid.pending, email])).toEqual([])
    expect((await device().auth.signInWithPassword({ email, password: PASSWORD })).data.session).toBeNull()
    expect((await world.client('pending').auth.refreshSession()).error).toBeTruthy()
  })
})

describe('사진 파일', () => {
  it('최고 관리자만 지우게 할 수 있고, 거절하면 저장소에 닿지 않는다', async () => {
    await erase('residentB')
    const remove = vi.fn<PhotoBucket['delete']>()
    const on = { PHOTOS: { ...bucket, delete: remove } }
    for (const who of ['pending', 'suspended', 'suspendedAdmin', 'residentA', 'admin'] as const) {
      expect((await sweep(who, on)).status).toBe(403)
      expect((await world.client(who).rpc('admin_forget_erased_photos', { ids: [world.ids.photoB] })).error?.code).toBe('PT403')
    }
    expect((await send('/api/erased-photos', { method: 'POST' }, on)).status).toBe(401)
    expect((await sweep('superAdmin', on, { headers: { ...auth('superAdmin'), 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403)
    expect(remove).not.toHaveBeenCalled()
    expect(await boss().adminErasedPhotos()).toContain(world.ids.photoB)
  })
  it('무엇을 지울지는 DB만 정하고, 요청에 적힌 사진은 지우지 않는다', async () => {
    const body = JSON.stringify({ ids: [world.ids.photoA] })
    expect(await (await sweep('superAdmin', {}, { body })).json()).toEqual({ left: 0 })
    expect(await files()).toContain(`photos/${world.ids.photoA}`)
  })
  it('저장소가 고장 나면 목록이 남아, 다시 하면 지워진다', async () => {
    await erase('residentB')
    const before = await boss().adminErasedPhotos()
    const broken = { PHOTOS: { ...bucket, delete: () => Promise.reject(new Error('고장')) } }
    expect((await sweep('superAdmin', broken)).status).toBe(503)
    expect(await boss().adminErasedPhotos()).toEqual(before)
    await expect(world.as('residentA').photoUrl(world.ids.photoB)).rejects.toEqual(code('not_found'))
    await boss().adminSweepPhotos()
    expect(await boss().adminErasedPhotos()).toEqual([])
    expect(await files()).not.toContain(`photos/${world.ids.photoB}`)
  })
  it('한 번에 1,000개씩 나눠 끝까지 지운다', async () => {
    await sql`insert into private.erased_photos (id) select gen_random_uuid() from generate_series(1, 1001)`
    const remove = vi.fn<PhotoBucket['delete']>(() => Promise.resolve())
    const on = { PHOTOS: { ...bucket, delete: remove } }
    expect(await (await sweep('superAdmin', on)).json()).toEqual({ left: 1 })
    expect(await (await sweep('superAdmin', on)).json()).toEqual({ left: 0 })
    expect(remove.mock.calls.map(([keys]) => keys.length)).toEqual([1000, 1])
  })
  it('사진을 올리는 사이 지워지면 그 파일도 남지 않는다', async () => {
    const before = await files()
    const put: PhotoBucket['put'] = async (...args) => {
      await erase('residentB')
      await boss().adminSweepPhotos()
      return bucket.put(...args)
    }
    const response = await send('/api/photos', { method: 'POST', body: jpeg(), headers: auth('residentB') }, { PHOTOS: { put, get: (key) => bucket.get(key), delete: (keys) => bucket.delete(keys) } })
    expect(response.status).toBe(401)
    expect((await files()).filter((key) => !before.includes(key))).toEqual([])
  })
})

describe('안전장치', () => {
  it('완전 삭제가 끝난 뒤에도 DB의 삭제 방지는 그대로다', async () => {
    await sql.begin(async (tx) => {
      const claims = JSON.parse(Buffer.from(world.token('superAdmin').split('.')[1], 'base64url').toString())
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`
      const [{ seen }] = await tx`select public.admin_erase_preview(${world.uid.pending}) as seen`
      await tx`select public.admin_erase_member(${world.uid.pending}, '최서연', ${tx.json(seen)}, null)`
      // 같은 트랜잭션에서 이어서 불러도 막혀야 한다.
      await expect(tx.savepoint((inner) => inner`delete from private.defects where id = ${world.ids.defectA}`)).rejects.toThrow('지우지 않고')
      await expect(tx.savepoint((inner) => inner`delete from private.photos where id = ${world.ids.photoA}`)).rejects.toThrow('지우지 않습니다')
      await expect(tx.savepoint((inner) => inner`update private.defects set author_uid = null where id = ${world.ids.defectA}`)).rejects.toThrow('바꿀 수 없습니다')
      await expect(tx.savepoint((inner) => inner`update private.photos set owner_uid = null where id = ${world.ids.photoA}`)).rejects.toThrow('바꿀 수 없습니다')
    })
  })
  it('중간에 실패하면 아무것도 지워지지 않는다', async () => {
    await boss().adminSuspendMember(world.uid.residentB, '삭제 요청')
    const seen = await boss().adminErasePreview(world.uid.residentB)
    const contents = async () => JSON.stringify(await Promise.all(['defects', 'photos', 'members', 'logs', 'defect_changes', 'erased_photos'].map((name) => sql`select t::text from private.${sql(name)} t order by 1`)))
    const before = await contents()
    // 맨 마지막에 지우는 로그인 계정을 다른 표가 붙잡게 해서 실패시킨다.
    await sql`create table private.blocker (uid uuid references auth.users (id))`
    try {
      await sql`insert into private.blocker values (${world.uid.residentB})`
      await expect(boss().adminEraseMember(world.uid.residentB, '박도윤', seen, null)).rejects.toEqual(code('unavailable'))
      expect(await contents()).toBe(before)
    } finally {
      await sql`drop table private.blocker`
    }
    await expect(eraseUid(world.uid.residentB)).resolves.toBeUndefined()
  })
  it('같은 사람을 동시에 지워도 한 번만 되고, 다른 회원은 그대로다', async () => {
    await boss().adminSetRole(world.uid.admin, 'superAdmin', '교대')
    await boss().adminSuspendMember(world.uid.residentB, '삭제 요청')
    const seen = await boss().adminErasePreview(world.uid.residentB)
    const before = (await boss().adminMembers()).length
    const results = await Promise.allSettled((['superAdmin', 'admin'] as const).map((who) => world.as(who).adminEraseMember(world.uid.residentB, '박도윤', seen, null)))
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await boss().adminMembers()).toHaveLength(before - 1)
  })
  it('지우는 순간 본인이 쓰거나 가족이 고쳐도, 지운 사람의 것이 남지 않는다', async () => {
    for (let round = 0; round < 5; round += 1) {
      world = await createWorld()
      const [a, spouse, { residentA: uid }] = [world.as('residentA'), world.as('spouseA'), world.uid]
      const { photos } = await a.getDefect(world.ids.defectA)
      // 정지와 동시에 쓰던 글도 있을 수 있다.
      await Promise.allSettled([a.createCommon(commonInput()), a.uploadPhoto(jpeg()), boss().adminSuspendMember(uid, '삭제 요청')])
      const seen = await boss().adminErasePreview(uid)
      const [erased] = await Promise.allSettled([
        boss().adminEraseMember(uid, '김하늘', seen, false),
        a.createDefect(input()),
        spouse.updateDefect(world.ids.defectA, input({ photos })),
        spouse.setDefectStatus(world.ids.defectA, 'done'),
      ])
      if (erased.status === 'rejected') await eraseUid(uid, false)
      expect(await tablesWith([uid, world.ids.photoA, world.ids.defectA])).toEqual(['private.erased_photos'])
      await expect(spouse.listDefects()).resolves.toEqual([])
    }
  })
  it('id와 이름에 SQL을 넣어도 지워지지 않고 오류에 내부 내용이 나오지 않는다', async () => {
    const count = async () => (await sql`select from private.members`).length
    const before = await count()
    for (const bad of ["' or '1'='1", '', "x'; delete from private.members; --"]) {
      const error = await boss().adminEraseMember(bad, bad, { posts: 0, photos: 0, sharedPosts: 0, sharedPhotos: 0, sharedWith: [] }, true).then(() => null, (cause: { code: string; message: string }) => cause)
      expect(error?.code).toBe('invalid')
      expect(error?.message).not.toMatch(/delete|private|uuid/i)
    }
    expect(await count()).toBe(before)
  })
  it('빠른 가입 회원은 완전 삭제 기능을 쓰지 못한다', async () => {
    const api = await phone()
    await approve(world.as('admin'), (await api.me()).uid)
    for (const { call } of Object.values(eraseRules)) await expect(call(api, world)).rejects.toEqual(code('forbidden'))
  })
})
