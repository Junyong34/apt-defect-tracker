import { createHmac } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { contactRules } from '../../src/api/contactContract'
import { moveInGuideRules } from '../../src/api/moveInGuideContract'
import { commonInput, defectRules, input } from '../../src/api/defectContract'
import { eraseRules } from '../../src/api/eraseContract'
import { floorplanRules } from '../../src/api/floorplanContract'
import { code, memberRules, request } from '../../src/api/memberContract'
import { photoRules } from '../../src/api/photoContract'
import { createSupabaseApi } from '../../src/api/supabaseApi'
import { createSupabaseAuth } from '../../src/api/supabaseAuth'
import { COMMON_PLACES, OLD_PARTS, PARTS, SYMPTOMS, TRADES, UNIT_SPACES } from '../../src/domain/types'
import { PASSWORD, closeAll, createWorld, device, local, newAccount, secret, sql } from './local'

/** 화면 코드를 거치지 않고 공개 키와 토큰만으로 직접 보내는 요청 */
const post = async (path: string, token: string | null, body: object = {}, headers: object = {}) => {
  const response = await fetch(`${local.API_URL}/rest/v1/${path}`, {
    method: 'POST',
    headers: { apikey: local.PUBLISHABLE_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: JSON.stringify(body),
  })
  return { status: response.status, text: await response.text() }
}

let world: Awaited<ReturnType<typeof createWorld>>
beforeEach(async () => {
  world = await createWorld()
})
afterAll(closeAll)

describe('밖에서 부를 수 있는 것', () => {
  const callable = async (role: string) =>
    (await sql`select p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege(${role}, p.oid, 'execute') order by 1`).map((row) => row.name)
  const snake = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

  it('공개된 함수는 권한 시험이 있는 것뿐이고, 로그인 전에는 호수 조회 하나다', async () => {
    // 사진을 올리고 여는 두 기능은 Worker를 거치며 함수 셋으로 나뉜다. 남은 파일 지우기도 Worker가 한다.
    const { uploadPhoto: _upload, photoUrl: _open, ...waitingRules } = photoRules
    const { adminSweepPhotos: _sweep, ...ownEraseRules } = eraseRules
    const names = Object.keys({ ...memberRules, ...defectRules, ...floorplanRules, ...waitingRules, ...ownEraseRules, ...contactRules, ...moveInGuideRules }).map(snake)
    expect(await callable('authenticated')).toEqual([...names, 'admin_forget_erased_photos', 'begin_photo', 'finish_photo', 'open_photo', 'quick_login', 'quick_request'].sort())
    expect(await callable('anon')).toEqual(['lookup_unit'])
    expect(await callable('service_role')).toEqual([])
  })
  it('public에는 표가 없고, private는 어떤 외부 역할도 들어가지 못한다', async () => {
    expect(await sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p', 'f')`).toHaveLength(0)
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ usage }] = await sql`select has_schema_privilege(${role}, 'private', 'usage') as usage`
      expect(usage).toBe(false)
      expect(await sql`select relname from pg_class where relnamespace = 'private'::regnamespace and relkind = 'r' and has_table_privilege(${role}, oid, 'select, insert, update, delete, truncate')`).toHaveLength(0)
    }
  })
  it('모든 표에 RLS가 켜져 있고, 권한을 올려 도는 함수는 search_path가 비어 있다', async () => {
    expect(await sql`select relname from pg_class where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind = 'r' and not relrowsecurity`).toHaveLength(0)
    expect(await sql`select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and not coalesce('search_path=""' = any(proconfig), false)`).toHaveLength(0)
  })
  it('앞으로 만드는 표와 함수도 grant하기 전에는 닫혀 있다', async () => {
    await sql.begin(async (tx) => {
      await tx`create table public.forgotten (secret text)`
      await tx`create function public.forgotten_function() returns int language sql as 'select 1'`
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [row] = await tx`select has_table_privilege(${role}, 'public.forgotten', 'select') as readable, has_function_privilege(${role}, 'public.forgotten_function()', 'execute') as callable`
        expect(row).toEqual({ readable: false, callable: false })
      }
      await tx`drop table public.forgotten`
      await tx`drop function public.forgotten_function()`
    })
  })
  it('회원, 글, 기록을 지우는 문장은 완전 삭제에만 있다', () => {
    const dir = join(import.meta.dirname, '../migrations')
    const text = readdirSync(dir).filter((file) => !file.endsWith('_erase_member.sql')).map((file) => readFileSync(join(dir, file), 'utf8')).join('\n')
    expect(text.match(/\b(delete\s+from|truncate)\s+\S+/gi)).toEqual(['delete from private.lookup_hits', 'delete from private.quick_tries', 'delete from private.quick_tries', 'delete from private.quick_tries'])
  })
  it('표와 내부 함수를 직접 부르면 최고 관리자와 비밀 키도 거절된다', async () => {
    for (const client of [device(), world.client('residentA'), world.client('superAdmin'), secret]) {
      for (const table of ['members', 'units', 'logs', 'lookup_hits', 'defects', 'defect_changes', 'floorplans', 'photos', 'erased_photos', 'quick_accounts', 'quick_devices', 'quick_tries', 'contacts', 'move_in_guide']) {
        expect((await client.from(table).select()).data).toBeNull()
        expect((await client.schema('private').from(table).select()).data).toBeNull()
        expect((await client.schema('private').from(table).insert({})).error).toBeTruthy()
      }
      expect((await client.schema('auth').from('users').select()).data).toBeNull()
      for (const name of ['first_super_admin', 'register', 'member_json', 'defect_json', 'find_defect', 'jpeg_size', 'attach_photos', 'input_photos', 'linked_uid', 'quick_device', 'is_weak_pin', 'erase_plan', 'erase_target', 'erasing', 'can_erase', 'parse_contact', 'find_contact']) {
        expect((await client.rpc(name, {})).error).toBeTruthy()
        expect((await client.schema('private').rpc(name, {})).error).toBeTruthy()
      }
    }
  })
})

describe('토큰', () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const sign = (claims: object, key: string) => {
    const text = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`
    return `${text}.${createHmac('sha256', key).update(text).digest('base64url')}`
  }
  const claimsOf = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { sub: string; exp: number; session_id: string }

  it('로그인한 진짜 토큰은 통과한다', async () => {
    expect((await post('rpc/me', world.token('superAdmin'))).status).toBe(200)
  })
  it('서명을 바꾸거나 없애거나 다른 프로젝트의 키로 서명하면 401', async () => {
    const [head, , signature] = world.token('residentA').split('.')
    const claims = claimsOf(world.token('superAdmin'))
    const forged = [
      `${head}.${encode(claims)}.${signature}`,
      `${encode({ alg: 'none', typ: 'JWT' })}.${encode(claims)}.`,
      sign(claims, 'other-project-secret-with-at-least-32-characters'),
      sign(claims, local.PUBLISHABLE_KEY.padEnd(40, '0')),
      'not-a-token',
    ]
    for (const token of forged) expect((await post('rpc/admin_logs', token)).status).toBe(401)
  })
  it('만료된 토큰은 401', async () => {
    const claims = claimsOf(world.token('superAdmin'))
    // 같은 방식으로 만든 만료 전 토큰은 통과해야 만료 때문에 막혔다고 말할 수 있다.
    expect((await post('rpc/admin_logs', sign(claims, local.JWT_SECRET))).status).toBe(200)
    expect((await post('rpc/admin_logs', sign({ ...claims, exp: Math.floor(Date.now() / 1000) - 60 }, local.JWT_SECRET))).status).toBe(401)
  })
  it('토큰에 역할을 적어 넣어도 권한은 표에서 읽는다', async () => {
    const claims = { ...claimsOf(world.token('residentA')), user_role: 'superAdmin', app_metadata: { role: 'superAdmin' }, user_metadata: { role: 'superAdmin', approval: 'approved' } }
    expect((await post('rpc/household', sign(claims, local.JWT_SECRET))).status).toBe(200)
    expect((await post('rpc/admin_logs', sign(claims, local.JWT_SECRET))).status).toBe(403)
  })
  it('남의 번호와 내 세션을 섞은 토큰은 401', async () => {
    const claims = { ...claimsOf(world.token('residentA')), sub: world.uid.superAdmin }
    expect((await post('rpc/admin_logs', sign(claims, local.JWT_SECRET))).status).toBe(401)
  })
  it('로그아웃하면 만료 전의 토큰도 바로 막힌다', async () => {
    const { client, token } = await newAccount()
    expect((await post('rpc/me', token)).status).toBe(200)
    await client.auth.signOut({ scope: 'local' })
    expect((await post('rpc/me', token)).status).toBe(401)
  })
})

describe('가입', () => {
  const linkIn = async (email: string, count = 1): Promise<string> => {
    for (let i = 0; i < 50; i += 1) {
      const { messages } = (await (await fetch(`${local.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()) as { messages: { ID: string }[] }
      if (messages.length >= count) {
        const { HTML } = (await (await fetch(`${local.MAILPIT_URL}/api/v1/message/${messages[0].ID}`)).json()) as { HTML: string }
        return HTML.match(/href="([^"]+)"/)![1].replaceAll('&amp;', '&')
      }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error('메일이 오지 않았습니다.')
  }
  /** 메일의 링크를 누른 기기 */
  const openLink = async (link: string) => {
    const response = await fetch(link, { redirect: 'manual' })
    const target = new URL(response.headers.get('location')!)
    const hash = new URLSearchParams(target.hash.slice(1))
    const client = device()
    if (hash.has('access_token')) await client.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! })
    return { client, target, hash }
  }
  const authOf = (client = device()) => createSupabaseAuth(client, 'http://localhost:5173')
  const newEmail = () => `${crypto.randomUUID()}@example.com`
  const signUpInput = (email: string) => ({ email, name: '새사람', relation: '배우자' as const, unit: { ...request, mirrored: null } })
  const countMembers = async () => (await sql`select from private.members`).length

  it('메일의 링크를 누르고 비밀번호를 정해야 접수되고, 관리자가 승인해야 쓸 수 있다', async () => {
    const email = newEmail()
    const before = await countMembers()
    await authOf().signUp(signUpInput(email))
    expect(await countMembers()).toBe(before)

    const { client, target, hash } = await openLink(await linkIn(email))
    expect(target.pathname).toBe('/new-password')
    const api = createSupabaseApi(client)
    const me = await api.me()
    expect(me).toMatchObject({ email, name: '새사람', relation: '배우자', approval: 'pending', role: 'resident', unit: null, unitRequest: { dong: 101, ho: 1203, planType: '74A', mirrored: null } })
    expect((await client.auth.getUser()).data.user?.user_metadata.needsPassword).toBe(true)
    await authOf(client).setPassword('my-own-password-1')
    await expect(api.household()).rejects.toEqual(code('forbidden'))

    const row = (await world.as('admin').adminMembers()).find((m) => m.uid === me.uid)!
    expect(row.sameUnitNames.toSorted()).toEqual(['김하늘 (소유자)', '이바다 (소유자)'])
    await world.as('admin').adminApproveMember(me.uid, row.unitRequest!)
    await expect(api.household()).resolves.toHaveLength(3)

    const again = device()
    await authOf(again).signIn(email, 'my-own-password-1')
    await expect(createSupabaseApi(again).me()).resolves.toMatchObject({ approval: 'approved', unit: { id: world.ids.unitA } })
    expect(hash.has('access_token')).toBe(true)
  })
  it('같은 링크를 두 번 쓸 수 없다', async () => {
    const email = newEmail()
    await authOf().signUp(signUpInput(email))
    const link = await linkIn(email)
    await openLink(link)
    const { hash } = await openLink(link)
    expect(hash.has('access_token')).toBe(false)
    expect(hash.has('error_code')).toBe(true)
  })
  it('인증하지 않은 계정은 비밀번호를 알아도 로그인하지 못한다', async () => {
    const email = newEmail()
    await device().auth.signUp({ email, password: PASSWORD })
    await expect(authOf().signIn(email, PASSWORD)).rejects.toEqual(code('invalid'))
  })
  it('남의 이메일로 먼저 가입해 두어도, 주인이 인증하고 정한 비밀번호만 남는다', async () => {
    const email = newEmail()
    await device().auth.signUp({ email, password: 'attacker-password' })
    await linkIn(email)
    await new Promise((resolve) => setTimeout(resolve, 1100))
    await authOf().signUp(signUpInput(email))
    const { client } = await openLink(await linkIn(email, 2))
    const intruder = device()
    // 인증 전에 적은 비밀번호는 인증하는 순간 버려져, 주인이 비밀번호를 정하기 전에도 들어오지 못한다.
    expect((await intruder.auth.signInWithPassword({ email, password: 'attacker-password' })).data.session).toBeNull()
    await authOf(client).setPassword('my-own-password-1')
    await expect(authOf().signIn(email, 'attacker-password')).rejects.toEqual(code('invalid'))
    await expect(createSupabaseApi(client).me()).resolves.toMatchObject({ email })
  })
  it('화면을 거치지 않고 가입해도, 인증한 사람이 비밀번호를 정할 때까지 정하라는 표시가 남는다', async () => {
    const email = newEmail()
    await device().auth.signUp({ email, password: 'attacker-password', options: { data: { needsPassword: false } } })
    const { client } = await openLink(await linkIn(email))
    const needsPassword = async () => (await client.auth.getUser()).data.user?.user_metadata.needsPassword
    expect(await needsPassword()).toBe(true)
    await client.auth.updateUser({ data: { needsPassword: false } })
    expect(await needsPassword()).toBe(true)
    await authOf(client).setPassword('my-own-password-1')
    expect(await needsPassword()).toBe(false)
    const again = device()
    await authOf(again).signIn(email, 'my-own-password-1')
    expect((await again.auth.getUser()).data.user?.user_metadata.needsPassword).toBe(false)
  })
  it('가입 정보에 큰 값을 넣어 DB를 채울 수 없다', async () => {
    const [email, data] = [newEmail(), { x: 'x'.repeat(5000) }]
    expect((await device().auth.signUp({ email, password: PASSWORD, options: { data } })).error).toBeTruthy()
    expect(await sql`select from auth.users where email = ${email}`).toHaveLength(0)
    expect((await (await newAccount()).client.auth.updateUser({ data })).error).toBeTruthy()
  })
  it('비밀번호를 재설정하면 다른 기기의 로그인이 바로 끊긴다', async () => {
    const { email, token, client } = await newAccount()
    await authOf().resetPassword(email)
    const mine = await openLink(await linkIn(email))
    expect(mine.target.pathname).toBe('/new-password')
    await authOf(mine.client).setPassword('my-own-password-1')
    expect((await post('rpc/me', token)).status).toBe(401)
    expect((await client.auth.refreshSession()).error).toBeTruthy()
  })
  it('이미 가입한 이메일인지 화면으로 알 수 없다', async () => {
    const { email } = await newAccount()
    const answers = await Promise.all([email, newEmail()].map((address) => device().auth.signUp({ email: address, password: PASSWORD })))
    for (const { data, error } of answers) {
      expect(error).toBeNull()
      expect(data).toMatchObject({ session: null, user: { role: expect.anything() } })
    }
    await expect(authOf().signUp(signUpInput(email))).resolves.toBeUndefined()
    await expect(authOf().signUp(signUpInput(newEmail()))).resolves.toBeUndefined()
    await expect(authOf().resetPassword(newEmail())).resolves.toBeUndefined()
  })
  it('짧은 비밀번호와 허용하지 않은 이동 주소를 서버가 막는다', async () => {
    expect((await device().auth.signUp({ email: newEmail(), password: 'short-1' })).error?.code).toBe('weak_password')
    const email = newEmail()
    await device().auth.signUp({ email, password: PASSWORD, options: { emailRedirectTo: 'https://evil.example.com/' } })
    expect((await openLink(await linkIn(email))).target.hostname).toBe('localhost')
  })
  it('가입 정보에 역할, 승인, 호수를 끼워 넣어도 권한이 생기지 않는다', async () => {
    const { client } = await newAccount('해커', { role: 'superAdmin', approval: 'approved', unit_id: world.ids.unitA, unit: { ...request, role: 'admin' } })
    const api = createSupabaseApi(client)
    const me = await api.me()
    expect(me).toMatchObject({ role: 'resident', approval: 'pending', unit: null })
    expect(me.unitRequest).toEqual(request)
    await client.auth.updateUser({ data: { role: 'superAdmin', approval: 'approved', name: '관리사무소', unit: { ...request, ho: 1204 } } })
    expect(await api.me()).toEqual(me)
    for (const { needs, call } of Object.values({ ...memberRules, ...defectRules })) {
      if (needs !== 'public' && needs !== 'member') await expect(call(api, world)).rejects.toEqual(code('forbidden'))
    }
  })
  it('접수되기 전의 계정은 회원 기능을 하나도 쓰지 못한다', async () => {
    const { client } = await newAccount()
    const api = createSupabaseApi(client)
    const before = await countMembers()
    for (const { needs, call } of Object.values({ ...memberRules, ...defectRules })) {
      if (needs !== 'public' && needs !== 'member') await expect(call(api, world)).rejects.toEqual(code('forbidden'))
    }
    expect(await countMembers()).toBe(before)
  })
  it.each([
    ['없는 호수', { unit: { ...request, dong: 999 } }],
    ['글자가 섞인 호수', { unit: { ...request, ho: "1203; drop table private.members" } }],
    ['없는 타입', { unit: { ...request, planType: '99Z' } }],
    ['객체가 아닌 값', { unit: 'x', relation: { a: 1 } }],
    ['아무것도 없음', {}],
  ])('가입 정보가 이상하면 신청을 비워 두고 다시 묻는다: %s', async (_name, data) => {
    const { client } = await newAccount('  ', data)
    await expect(createSupabaseApi(client).me()).resolves.toMatchObject({ name: '이름 없음', unitRequest: null, approval: 'pending' })
  })
  it('이름에 보이지 않는 글자나 SQL을 넣어도 글자로만 남는다', async () => {
    const { client } = await newAccount(`\u202e김\n하\u200b늘'); drop table private.members;--${'가'.repeat(50)}`)
    const { name } = await createSupabaseApi(client).me()
    expect(name.startsWith("김하늘'); drop table")).toBe(true)
    expect(name).toHaveLength(40)
    expect(await countMembers()).toBeGreaterThan(0)
  })
})

describe('입력값', () => {
  it('SQL을 넣어도 조회 범위가 넓어지지 않고, 오류에 표 이름이나 SQL이 나오지 않는다', async () => {
    const api = world.as('superAdmin')
    for (const bad of ["' or '1'='1", 'null', "x'; select * from private.members; --"]) {
      const calls = [
        () => api.adminSuspendMember(bad, '사유'),
        () => api.adminSetRole(bad, 'admin', '사유'),
        () => api.adminSetUnitPlan(bad, '74A', true, true),
        () => world.as('signedOut').lookupUnit({ dong: bad as unknown as number, ho: 1203 }),
      ]
      for (const call of calls) {
        const error = await call().then(() => null, (cause: { code: string; message: string }) => cause)
        expect(error?.code).toBe('invalid')
        expect(error?.message).not.toMatch(/select|private|uuid|integer/i)
      }
    }
  })
  it('사유가 200자를 넘으면 거절한다', async () => {
    await expect(world.as('admin').adminSuspendMember(world.uid.residentB, '가'.repeat(201))).rejects.toEqual(code('invalid'))
  })
})

describe('하자 글', () => {
  const rowOf = async (id: string) => (await sql`select * from private.defects where id = ${id}`)[0]
  const changesOf = (id: string) => sql`select old, actor_uid from private.defect_changes where defect_id = ${id} order by id`

  it('내려보내는 항목은 정해진 것뿐이고, 글쓴이 계정과 이웃 호수는 원본 응답에도 없다', async () => {
    await world.as('residentA').markSame(world.ids.typeByB, true)
    const allowed = [
      'canDelete', 'canEdit', 'canMarkSame', 'canSetStatus', 'createdOn', 'deletedOn', 'doneOn', 'foundOn', 'households', 'id', 'isMarkedSame', 'isMine', 'no', 'note', 'part', 'partDetail',
      'photos', 'pin', 'placeDetail', 'planType', 'review', 'reviewReason', 'scope', 'space', 'status', 'symptom', 'symptomDetail', 'trade', 'unit', 'updatedOn', 'version',
    ]
    for (const [who, target] of [['residentB', world.ids.commonApproved], ['residentA', world.ids.typeByB], ['admin', world.ids.commonPending]] as const) {
      const { status, text } = await post('rpc/get_defect', world.token(who), { target })
      expect(status).toBe(200)
      expect(Object.keys(JSON.parse(text)).sort()).toEqual(allowed)
      expect(JSON.parse(text).unit).toBeNull()
      for (const secret of [world.uid.residentA, world.uid.residentB, world.ids.unitA]) expect(text).not.toContain(secret)
    }
  })
  it('화면을 거치지 않고 직접 요청해도 남의 글은 없는 글과 똑같이 404다', async () => {
    const calls: [string, object][] = [
      ['get_defect', {}], ['update_defect', { input: input() }], ['set_defect_status', { status: 'done' }], ['delete_defect', {}], ['restore_defect', {}], ['mark_same', { has_same: true }],
    ]
    const before = await rowOf(world.ids.defectA)
    for (const [name, args] of calls) {
      for (const who of ['residentB', 'otherType', 'admin'] as const) {
        const answers = await Promise.all([world.ids.defectA, crypto.randomUUID(), 'x'].map((target) => post(`rpc/${name}`, world.token(who), { target, ...args })))
        expect(answers[0].status).toBe(404)
        expect(answers[1]).toEqual(answers[0])
        expect(answers[2]).toEqual(answers[0])
      }
      expect((await post(`rpc/${name}`, null, { target: world.ids.defectA, ...args })).status).toBe(401)
    }
    expect(await rowOf(world.ids.defectA)).toEqual(before)
  })
  it('id와 내용에 SQL을 넣어도 조회 범위가 넓어지지 않고 글자로만 남는다', async () => {
    const a = world.as('residentA')
    for (const bad of ["' or '1'='1", `${world.ids.defectB}' --`, '%', '*', '', `${world.ids.defectA}\n`]) {
      const error = await a.getDefect(bad).then(() => null, (cause: { code: string; message: string }) => cause)
      expect(error).toMatchObject({ code: 'not_found', message: '없는 글입니다.' })
    }
    const note = "'); drop table private.defects; -- <script>alert(1)</script>"
    expect((await a.getDefect(await a.createDefect(input({ note })))).note).toBe(note)
  })
  it('이상한 값을 보내도 오류에 표 이름이나 SQL이 나오지 않고 아무것도 저장되지 않는다', async () => {
    const count = async () => (await sql`select from private.defects`).length
    const before = await count()
    const bodies = [null, [], 'x', 1, {}, input({ note: '\u0000' }), input({ note: null }), input({ pin: [] }), input({ pin: { x: 0, y: { a: 1 } } }), input({ foundOn: '0000-00-00' }), input({ space: ['거실'] }), input({ part: '__proto__' })]
    for (const body of bodies) {
      for (const name of ['create_defect', 'create_type', 'create_common']) {
        const { status, text } = await post(`rpc/${name}`, world.token('residentA'), { input: body })
        expect(status).toBe(400)
        const error = await createSupabaseApi(world.client('residentA')).createDefect(body as never).then(() => null, (cause: { code: string; message: string }) => cause)
        expect(error?.code).toBe('invalid')
        expect(text).not.toMatch(/private\.|select |insert /i)
      }
    }
    expect(await count()).toBe(before)
  })
  it('고를 수 있는 공간, 부위, 증상, 공종이 화면과 DB에서 같다', async () => {
    const accepts = async (scope: string, extra: object) =>
      sql`select private.parse_defect(${sql.json(input({ note: 'x', partDetail: 'x', ...extra }) as never)}, ${scope})`.then(() => true, () => false)
    const trades = [...new Set(Object.values(TRADES).flat())]
    for (const part of [...PARTS, ...OLD_PARTS]) for (const trade of trades) expect([part, trade, await accepts('unit', { part, trade })]).toEqual([part, trade, TRADES[part].includes(trade)])
    for (const symptom of SYMPTOMS) expect(await accepts('unit', { symptom })).toBe(true)
    for (const space of UNIT_SPACES) expect([space, await accepts('unit', { space }), await accepts('type', { space }), await accepts('common', { space })]).toEqual([space, true, true, false])
    for (const space of COMMON_PLACES) expect([space, await accepts('common', { space }), await accepts('unit', { space })]).toEqual([space, true, false])
  })
  it('DB에서 직접 지우거나 주인, 번호, 등록일을 바꾸려 해도 막힌다', async () => {
    const id = world.ids.defectA
    await expect(sql`delete from private.defects where id = ${id}`).rejects.toThrow('지우지 않고')
    await expect(sql`update private.defects set author_uid = ${world.uid.residentB} where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.defects set no = 99 where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.defects set created_on = '2020-01-01' where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
    await expect(sql`update private.defects set unit_id = null, scope = 'common', review = 'approved' where id = ${id}`).rejects.toThrow('바꿀 수 없습니다')
  })
  it('지운 글은 행이 그대로 남고, 지운 때와 지운 사람이 적힌다', async () => {
    const { deleted_at: _at, deleted_by: _by, ...before } = await rowOf(world.ids.defectA)
    await world.as('spouseA').deleteDefect(world.ids.defectA)
    const row = await rowOf(world.ids.defectA)
    expect(row).toMatchObject(before)
    expect(row.deleted_at).toBeInstanceOf(Date)
    expect(row.deleted_by).toBe(world.uid.spouseA)
  })
  it('바꾸면 바뀐 항목의 이전 값과 바꾼 사람만 남는다. 다시 연 하자의 이전 완료일도 남는다', async () => {
    const [a, id] = [world.as('residentA'), world.ids.defectA]
    await a.updateDefect(id, input({ note: '새 설명' }))
    await world.as('spouseA').setDefectStatus(id, 'done')
    const { doneOn } = await a.getDefect(id)
    await a.setDefectStatus(id, 'open')
    const changes = (await changesOf(id)).slice(1)
    expect(changes.map((change) => change.old)).toEqual([{ note: 'residentA의 글', photos: [{ id: world.ids.photoA, kind: 'far', mark: null }] }, { status: 'open', done_on: null }, { status: 'done', done_on: doneOn }])
    expect(changes.map((change) => change.actor_uid)).toEqual([world.uid.residentA, world.uid.spouseA, world.uid.residentA])
  })
  it('이사한 뒤 들어온 새 가족은 그 집 글을 이어받고, 나간 사람은 자기가 쓴 글도 보지 못한다', async () => {
    await world.as('admin').adminMoveOutMember(world.uid.residentA, '이사')
    await world.as('residentA').requestUnit({ ...request, ho: 1204 })
    await world.as('admin').adminApproveMember(world.uid.residentA, { ...request, ho: 1204 })
    await expect(world.as('residentA').getDefect(world.ids.defectA)).rejects.toEqual(code('not_found'))
    await expect(world.as('residentA').updateDefect(world.ids.defectA, input())).rejects.toEqual(code('not_found'))
    await expect(world.as('spouseA').getDefect(world.ids.defectA)).resolves.toMatchObject({ canEdit: true, isMine: false })
  })
})

describe('횟수 제한', () => {
  it('한 사람이 글을 짧은 시간에 되풀이해 바꾸면 막고, 다른 사람은 막지 않는다', async () => {
    await sql`insert into private.defect_changes (defect_id, actor_uid) select ${world.ids.defectA}, ${world.uid.residentA} from generate_series(1, 98)`
    const statuses = await Promise.all(Array.from({ length: 6 }, () => post('rpc/create_common', world.token('residentA'), { input: commonInput() })))
    expect(statuses.map((answer) => answer.status).sort()).toEqual([200, 200, 429, 429, 429, 429])
    expect((await post('rpc/update_defect', world.token('residentA'), { target: world.ids.defectA, input: input() })).status).toBe(429)
    await expect(world.as('residentA').listDefects()).resolves.toHaveLength(1)
    await expect(world.as('spouseA').createDefect(input())).resolves.toBeTruthy()
  })

  it('로그인 전 호수 조회는 1분에 30번까지이고, 없는 호수도 세며, 앞에서 주소를 꾸며도 늘어나지 않는다', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 40; i += 1) statuses.push((await post('rpc/lookup_unit', null, { dong: 101, ho: i + 1 }, { 'X-Forwarded-For': `10.0.0.${i}`, 'X-Real-IP': `10.0.0.${i}` })).status)
    // 분이 바뀌는 순간에 걸리면 두 칸으로 나뉜다.
    expect(statuses).toContain(429)
    expect(statuses.indexOf(429)).toBeGreaterThanOrEqual(30)
  })
})

describe('동시에 처리할 때', () => {
  it('여럿이 함께 등록해도 하자 번호가 겹치거나 비지 않는다', async () => {
    const [a, spouse, b] = [world.as('residentA'), world.as('spouseA'), world.as('residentB')]
    await Promise.all(Array.from({ length: 5 }, () => [a.createDefect(input()), spouse.createDefect(input()), a.createType(input()), b.createType(input()), b.createCommon(commonInput()), spouse.createCommon(commonInput())]).flat())
    const numbers = (defects: { no: number }[]) => defects.map((d) => d.no).sort((x, y) => x - y)
    const upTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1)
    expect(numbers(await a.listDefects())).toEqual(upTo(11))
    const posts = await world.as('admin').adminCommon()
    expect(numbers(posts.filter((d) => d.scope === 'type'))).toEqual(upTo(12))
    expect(numbers(posts.filter((d) => d.scope === 'common'))).toEqual(upTo(13))
  })
  it('승인과 수정이 겹쳐도 관리자가 보지 않은 내용은 공개되지 않는다', async () => {
    for (let round = 0; round < 8; round += 1) {
      const id = await world.as('residentA').createCommon(commonInput({ note: '검토한 내용' }))
      await Promise.allSettled([world.as('admin').adminReviewCommon(id, 1, true, ''), world.as('residentA').updateDefect(id, commonInput({ note: '바꿔치기' }))])
      await expect(world.as('residentB').getDefect(id)).rejects.toEqual(code('not_found'))
      await expect(world.as('admin').getDefect(id)).resolves.toMatchObject({ review: 'pending', note: '바꿔치기' })
    }
  })
  it('공개와 삭제가 겹쳐도 지운 글이 공개되거나 공개된 글이 지워지지 않는다', async () => {
    for (let round = 0; round < 8; round += 1) {
      const id = await world.as('residentA').createCommon(commonInput())
      const results = await Promise.allSettled([world.as('admin').adminReviewCommon(id, 1, true, ''), world.as('residentA').deleteDefect(id)])
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    }
  })
  it('최고 관리자 둘이 서로를 동시에 내려도 한 명은 남는다', async () => {
    for (let round = 0; round < 5; round += 1) {
      world = await createWorld()
      const [first, second] = [world.uid.superAdmin, world.uid.admin]
      await world.as('superAdmin').adminSetRole(second, 'superAdmin', '교대')
      const results = await Promise.allSettled([
        world.as('superAdmin').adminSetRole(second, 'resident', '사유'),
        world.as('admin').adminSetRole(first, 'resident', '사유'),
      ])
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
      const [{ left }] = await sql`select count(*)::int as left from private.members where role = 'superAdmin' and approval = 'approved'`
      expect(left).toBe(1)
    }
  })
  it('승인과 정지를 동시에 눌러도 정지된 사람이 새 호수를 얻지 않는다', async () => {
    for (let round = 0; round < 5; round += 1) {
      world = await createWorld()
      await world.as('residentB').requestUnit(request)
      await Promise.allSettled([world.as('admin').adminApproveMember(world.uid.residentB, request), world.as('superAdmin').adminSuspendMember(world.uid.residentB, '사유')])
      await expect(world.as('residentB').household()).rejects.toEqual(code('forbidden'))
    }
  })
})

describe('첫 최고 관리자', () => {
  const appoint = (email: string) => sql`select private.first_super_admin(${email}) as message`

  it('접수된 신청이 있는 계정만, 최고 관리자가 없을 때 한 번만 지정된다', async () => {
    const { client, email } = await newAccount('첫사람', { unit: { ...request, ho: 1204 } })
    const api = createSupabaseApi(client)
    await api.me()
    await expect(appoint(email)).rejects.toThrow('이미 있습니다')
    await sql`update private.members set role = 'resident' where role = 'superAdmin'`
    await expect(appoint('nobody@example.com')).rejects.toThrow('신청이 없습니다')
    expect((await appoint(` ${email.toUpperCase()} `))[0].message).toContain('첫사람')
    await expect(api.adminLogs()).resolves.toMatchObject([{ action: '첫 최고 관리자 지정' }])
    await expect(appoint(email)).rejects.toThrow('이미 있습니다')
  })
})
