import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { defectRules, input } from '../../src/api/defectContract'
import { floorplanRules, planBytes } from '../../src/api/floorplanContract'
import { approve, code, memberRules, type Who } from '../../src/api/memberContract'
import { photoRules } from '../../src/api/photoContract'
import { createSupabaseApi } from '../../src/api/supabaseApi'
import { createSupabaseAuth } from '../../src/api/supabaseAuth'
import type { QuickInput } from '../../src/domain/types'
import { isWeakPin } from '../../src/domain/validate'
import { PASSWORD, closeAll, createWorld, device, local, newAccount, secret, send, sql } from './local'

let world: Awaited<ReturnType<typeof createWorld>>
beforeEach(async () => {
  world = await createWorld()
})
afterAll(closeAll)

const mine: QuickInput = { dong: 101, ho: 1203, nickname: '별빛맘', pin: '730518' }
const apiOf = (client: SupabaseClient) => createSupabaseApi(client, { send })
const authOf = (client: SupabaseClient) => createSupabaseAuth(client, 'http://localhost:5173')

async function apply(extra: Partial<QuickInput> = {}) {
  const client = device()
  await authOf(client).quickSignUp({ ...mine, ...extra })
  const api = apiOf(client)
  return { client, api, me: await api.me() }
}
async function join(extra: Partial<QuickInput> = {}) {
  const joined = await apply(extra)
  await approve(world.as('admin'), joined.me.uid)
  return joined
}
/** 화면을 거치지 않고 로그인 함수만 부른 답 */
const anonymous = async () => {
  const client = device()
  expect((await client.auth.signInAnonymously()).error).toBeNull()
  return client
}
const login = async (client: SupabaseClient, extra: Partial<QuickInput> = {}) => {
  const { data, error } = await client.rpc('quick_login', { ...mine, ...extra })
  return error?.code ?? data
}
const rowsOf = async (who: Who = 'admin') => world.as(who).adminMembers()

describe('빠른 가입', () => {
  it('신청하고, 관리자가 번호를 보고 승인하면, 신청한 기기에서 바로 쓴다', async () => {
    const { api, me } = await apply()
    expect(me).toMatchObject({ name: '별빛맘', relation: '카페 닉네임', email: null, approval: 'pending', role: 'resident', unit: null, unitRequest: { dong: 101, ho: 1203, planType: '74A', mirrored: null } })
    expect(me.quickCode).toMatch(/^\d{4}$/)
    await expect(api.listDefects()).rejects.toEqual(code('forbidden'))

    const row = (await rowsOf()).find((m) => m.uid === me.uid)!
    expect(row).toMatchObject({ quickCode: me.quickCode, canDecide: true, resetsPin: false })
    expect(row.sameUnitNames).toHaveLength(2)
    expect((await world.as('admin').adminSummary()).waitingMembers).toBe(2)
    await world.as('admin').adminApproveMember(me.uid, row.unitRequest!)
    await expect(api.me()).resolves.toMatchObject({ approval: 'approved', unit: { id: world.ids.unitA } })
    expect((await api.listDefects()).map((d) => d.id)).toEqual([world.ids.defectA])
  })

  it('승인되기 전에는 승인이 필요한 기능을 하나도 쓰지 못한다', async () => {
    const { api } = await apply()
    for (const { needs, call } of Object.values({ ...memberRules, ...defectRules, ...floorplanRules, ...photoRules })) {
      if (needs !== 'public' && needs !== 'member') await expect((call as (a: typeof api, w: typeof world) => Promise<unknown>)(api, world)).rejects.toEqual(code('forbidden'))
    }
  })

  it('승인되기 전에는 신청한 호수의 타입 도면만 보고, 반려되거나 정지되면 보지 못한다', async () => {
    const plan = Buffer.from(planBytes(800, 500))
    await sql`insert into private.floorplans (plan_type, width, height, view, image, mirrored_image) values ('59A', 800, 500, '[0, 0, 800, 500]', ${plan}, ${plan})`
    const { api } = await apply()
    await expect(api.floorplan('74A')).resolves.toMatchObject({ type: '74A' })
    await expect(api.floorplan('59A')).resolves.toBeNull()
    const me = await api.me()
    // 신청에 다른 타입을 적어도 호수 표의 타입만 열린다.
    await api.requestUnit({ ...me.unitRequest!, planType: '59A' })
    await expect(api.floorplan('59A')).resolves.toBeNull()
    for (const approval of ['rejected', 'suspended']) {
      await sql`update private.members set approval = ${approval} where uid = ${me.uid}`
      await expect(api.floorplan('74A')).resolves.toBeNull()
    }
  })

  it('신청하면서 고른 방향은 승인될 때 적용되고, 이미 확인된 방향은 바꾸지 않는다', async () => {
    const admin = world.as('admin')
    for (const [address, expected] of [[world.ids.guessedUnit, false], [{ dong: 101, ho: 1204 }, true]] as const) {
      const { api } = await apply(address)
      const { uid, unitRequest } = await api.me()
      await api.requestUnit({ ...unitRequest!, mirrored: false })
      await approve(admin, uid)
      expect((await api.me()).unit).toMatchObject({ ...address, mirrored: expected, isOrientationChecked: true })
    }
  })

  it('신청하지 않은 익명 세션은 가장 낮은 단계의 기능도 쓰지 못하고 회원도 되지 않는다', async () => {
    const api = apiOf(await anonymous())
    const count = async () => (await sql`select from private.members`).length
    const before = await count()
    for (const { needs, call } of Object.values({ ...memberRules, ...defectRules, ...floorplanRules, ...photoRules })) {
      if (needs !== 'public') await expect((call as (a: typeof api, w: typeof world) => Promise<unknown>)(api, world)).rejects.toEqual(code('forbidden'))
    }
    expect(await count()).toBe(before)
  })

  it('승인된 뒤에도 남의 집과 관리자 기능은 막힌다', async () => {
    const { api } = await join()
    await expect(api.getDefect(world.ids.defectB)).rejects.toEqual(code('not_found'))
    await expect(api.photoUrl(world.ids.photoB)).rejects.toEqual(code('not_found'))
    for (const { needs, call } of Object.values(memberRules)) {
      if (needs === 'admin' || needs === 'superAdmin') await expect((call as (a: typeof api, w: typeof world) => Promise<unknown>)(api, world)).rejects.toEqual(code('forbidden'))
    }
  })

  it('같은 집에서 닉네임이 다르면 각자 가입하고 같은 목록을 본다', async () => {
    const [mom, son] = [await join(), await join({ nickname: '아들', pin: '604193' })]
    const id = await mom.api.createDefect(input())
    await expect(son.api.getDefect(id)).resolves.toMatchObject({ canEdit: true, isMine: false })
    await expect(son.api.household()).resolves.toHaveLength(4)
  })

  it.each<[string, Partial<QuickInput>]>([
    ['없는 호수', { dong: 999 }], ['빈 닉네임', { nickname: ' \u200b\u3164 ' }], ['긴 닉네임', { nickname: '가'.repeat(21) }],
    ['짧은 번호', { pin: '73051' }], ['글자가 섞인 번호', { pin: '73051a' }], ['전각 숫자', { pin: '７３０５１８' }], ['줄바꿈이 붙은 번호', { pin: '730518\n' }],
    ['쉬운 번호', { pin: '123456' }], ['호수로 만든 번호', { pin: '120399' }],
  ])('이상한 신청은 서버가 거절하고 남기지 않는다: %s', async (_name, extra) => {
    const client = await anonymous()
    expect((await client.rpc('quick_request', { ...mine, ...extra })).error?.code).toBe('PT400')
    await expect(apiOf(client).me()).rejects.toEqual(code('forbidden'))
  })

  it('쉬운 번호의 기준이 화면과 DB에서 같다', async () => {
    const pins = ['111111', '121212', '123123', '012345', '567890', '890123', '987654', '210987', '112233', '159753', '101777', '712037', '730518', '604193', '122112', '135790']
    const rows = await sql`select pin, private.is_weak_pin(pin, 101, 1203) as weak from unnest(${pins}::text[]) pin`
    expect(Object.fromEntries(rows.map(({ pin, weak }) => [pin, weak]))).toEqual(Object.fromEntries(pins.map((pin) => [pin, isWeakPin(pin, mine)])))
    expect(rows.filter(({ weak }) => !weak).map(({ pin }) => pin)).toEqual(['730518', '604193', '122112', '135790'])
  })

  it('한 기기에서 두 번 신청하지 못하고, 이메일 계정과 로그인하지 않은 사람은 부르지 못한다', async () => {
    const { client } = await apply()
    expect((await client.rpc('quick_request', { ...mine, nickname: '또' })).error?.code).toBe('PT409')
    for (const other of [world.client('residentA'), world.client('admin')]) {
      expect((await other.rpc('quick_request', mine)).error?.code).toBe('PT401')
      expect((await other.rpc('quick_login', mine)).error?.code).toBe('PT401')
    }
    expect((await device().rpc('quick_request', mine)).error?.code).toBe('42501')
  })

  it('이미 가입한 닉네임이어도 답이 같고, 겹친다는 사실은 관리자에게만 보인다', async () => {
    await join()
    const [again, fresh] = [await apply(), await apply({ nickname: '처음' })]
    const shape = ({ me }: typeof again) => ({ ...me, uid: '', name: '', quickCode: '' })
    expect(shape(again)).toEqual(shape(fresh))
    const rows = await rowsOf()
    expect(rows.find((m) => m.uid === again.me.uid)?.resetsPin).toBe(true)
    expect(rows.find((m) => m.uid === fresh.me.uid)?.resetsPin).toBe(false)
  })

  it('이메일 회원과 닉네임이 같아도 그 계정에 닿지 않는다', async () => {
    const { me } = await join({ nickname: '김하늘' })
    expect(me.uid).not.toBe(world.uid.residentA)
    await expect(world.as('residentA').me()).resolves.toMatchObject({ approval: 'approved', email: expect.stringContaining('@') })
  })
})

describe('다른 기기에서 로그인', () => {
  it('승인된 뒤에 동·호수, 닉네임, 간편번호가 모두 맞아야 들어오고, 같은 회원으로 보인다', async () => {
    const { me, api } = await apply()
    const laptop = device()
    await expect(authOf(laptop).quickSignIn(mine)).rejects.toEqual(code('invalid'))
    await approve(world.as('admin'), me.uid)
    await authOf(laptop).quickSignIn({ ...mine, nickname: ' 별빛 맘 ' })
    const there = apiOf(laptop)
    await expect(there.me()).resolves.toEqual(await api.me())

    // 두 기기에서 쓴 글이 모두 같은 회원의 것이어야 횟수 제한과 변경 기록이 나뉘지 않는다.
    const id = await there.createCommon({ ...input({ space: '주차장', pin: null }), placeDetail: '' })
    await expect(api.getDefect(id)).resolves.toMatchObject({ isMine: true })
    const [{ actor_uid }] = await sql`select actor_uid from private.defect_changes where defect_id = ${id}`
    expect(actor_uid).toBe(me.uid)
  })

  it('한 기기에서 로그아웃하면 그 토큰만 바로 막힌다', async () => {
    const phone = await join()
    const laptop = device()
    await authOf(laptop).quickSignIn(mine)
    const { access_token } = (await laptop.auth.getSession()).data.session!
    await authOf(laptop).signOut()
    const response = await fetch(`${local.API_URL}/rest/v1/rpc/me`, { method: 'POST', headers: { apikey: local.PUBLISHABLE_KEY, Authorization: `Bearer ${access_token}` } })
    expect(response.status).toBe(401)
    await expect(phone.api.listDefects()).resolves.toHaveLength(1)
  })

  it('없는 회원, 승인 전, 틀린 번호의 답이 같고, 막히는 때도 같다', async () => {
    await join()
    await apply({ nickname: '대기중' })
    const client = await anonymous()
    for (const extra of [{ pin: '999111' }, { nickname: '없는사람' }, { nickname: '대기중' }]) {
      const answers: unknown[] = []
      for (let i = 0; i < 6; i += 1) answers.push(await login(client, extra))
      expect(answers).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'wrong', 'locked'])
    }
  })

  it('5번 틀리면 맞는 번호도 15분 동안 막히지만, 이미 로그인한 기기는 그대로 쓴다', async () => {
    const { api } = await join()
    const attacker = await anonymous()
    for (let i = 0; i < 5; i += 1) await login(attacker, { pin: `99911${i}` })
    // 새 익명 세션을 만들어도 이어서 센다.
    expect(await login(await anonymous())).toBe('locked')
    await expect(api.listDefects()).resolves.toHaveLength(1)
    await sql`update private.quick_tries set at = at - interval '16 minutes'`
    expect(await login(await anonymous())).toBe('ok')
  })

  it('한꺼번에 보내도 5번까지만 확인한다', async () => {
    await join()
    const client = await anonymous()
    const answers = await Promise.all(Array.from({ length: 12 }, (_, i) => login(client, { pin: String(990110 + i) })))
    expect(answers.filter((answer) => answer === 'wrong')).toHaveLength(5)
    expect(answers.filter((answer) => answer === 'locked')).toHaveLength(7)
  })

  it('하루에 10번까지만 틀릴 수 있다', async () => {
    await join()
    await sql`insert into private.quick_tries (at, kind, target, ip) select now() - interval '20 hours', 'login', '101-1203-별빛맘', 'other' from generate_series(1, 10)`
    expect(await login(await anonymous())).toBe('locked')
    await sql`update private.quick_tries set at = at - interval '5 hours'`
    expect(await login(await anonymous())).toBe('ok')
  })

  it('한 주소에서 여러 사람의 번호를 돌아가며 넣어 보는 것도 한 시간에 20번까지다', async () => {
    const client = await anonymous()
    const answers: unknown[] = []
    for (let i = 0; i < 22; i += 1) answers.push(await login(client, { nickname: `이웃${i}` }))
    expect(answers.indexOf('locked')).toBe(20)
  })

  it('닉네임과 번호에 SQL을 넣어도 들어오지 못한다', async () => {
    await join()
    const client = await anonymous()
    expect(await login(client, { nickname: "' or '1'='1" })).toBe('wrong')
    expect(await login(client, { nickname: '%' })).toBe('wrong')
    for (const pin of ["' or 1=1", '', '$2a$10', null]) expect(await login(client, { pin: pin as string })).toBe('PT400')
  })

  it('간편번호와 그 해시는 어떤 답에도 나오지 않고, 표에는 해시만 있다', async () => {
    const { api } = await join()
    const text = JSON.stringify([await api.me(), await rowsOf(), await world.as('superAdmin').adminLogs()])
    expect(text).not.toMatch(/730518|\$2a\$|pin_?hash/i)
    const [{ pin_hash }] = await sql`select pin_hash from private.quick_accounts`
    expect(pin_hash).toMatch(/^\$2a\$10\$/)
  })
})

describe('간편번호를 잊었을 때', () => {
  it('다시 신청해 승인되면 번호만 바뀌고, 글은 남고, 전에 쓰던 기기는 끊긴다', async () => {
    const old = await join()
    const id = await old.api.createDefect(input())
    const fresh = await apply({ pin: '604193' })
    // 승인하기 전에는 아무것도 바뀌지 않는다.
    await expect(old.api.listDefects()).resolves.toHaveLength(2)
    expect(await login(await anonymous(), { pin: '604193' })).toBe('wrong')
    await approve(world.as('admin'), fresh.me.uid)

    await expect(fresh.api.me()).resolves.toMatchObject({ uid: old.me.uid, approval: 'approved' })
    await expect(fresh.api.getDefect(id)).resolves.toMatchObject({ isMine: true, canEdit: true })
    await expect(old.api.me()).rejects.toEqual(code('forbidden'))
    expect(await login(await anonymous())).toBe('wrong')
    expect(await login(await anonymous(), { pin: '604193' })).toBe('ok')
    const rows = await rowsOf()
    expect(rows.filter((m) => m.name === '별빛맘')).toHaveLength(1)
    expect((await world.as('superAdmin').adminLogs())[0]).toMatchObject({ action: '간편번호 다시 정하기 승인', targetUid: old.me.uid })
  })

  it('남이 일부러 막아 두어도 다시 신청해 승인되면 풀린다', async () => {
    await join()
    const attacker = await anonymous()
    for (let i = 0; i < 5; i += 1) await login(attacker, { pin: `99911${i}` })
    const fresh = await apply({ pin: '604193' })
    await approve(world.as('admin'), fresh.me.uid)
    expect(await login(await anonymous(), { pin: '604193' })).toBe('ok')
  })

  it('정지된 회원은 다시 신청해도 정지가 풀리지 않는다', async () => {
    const { me } = await join()
    await world.as('admin').adminSuspendMember(me.uid, '확인 필요')
    const fresh = await apply({ pin: '604193' })
    await expect(approve(world.as('admin'), fresh.me.uid)).rejects.toEqual(code('conflict'))
    const laptop = device()
    await authOf(laptop).quickSignIn(mine)
    await expect(apiOf(laptop).me()).resolves.toMatchObject({ approval: 'suspended' })
    await expect(apiOf(laptop).listDefects()).rejects.toEqual(code('forbidden'))
  })

  it('같은 닉네임으로 두 번 신청했으면 하나를 승인할 때 나머지는 닫힌다', async () => {
    const [first, second] = [await apply(), await apply({ pin: '604193' })]
    await approve(world.as('admin'), second.me.uid)
    await expect(first.api.me()).resolves.toMatchObject({ approval: 'rejected', reason: expect.stringContaining('다른 신청이 승인') })
    expect(await login(await anonymous())).toBe('wrong')
    expect(await login(await anonymous(), { pin: '604193' })).toBe('ok')
  })

  it('이사 처리하면 모든 기기가 막히고 간편번호로도 들어오지 못한다', async () => {
    const { me, api } = await join()
    await world.as('admin').adminMoveOutMember(me.uid, '이사')
    await expect(api.listDefects()).rejects.toEqual(code('forbidden'))
    expect(await login(await anonymous())).toBe('wrong')
  })

  it('호수를 옮겨 같은 닉네임의 다른 회원 자리를 빼앗지 못한다', async () => {
    await join()
    const other = await join({ ho: 1204 })
    await other.api.requestUnit({ dong: 101, ho: 1203, planType: '74A', mirrored: null })
    await expect(approve(world.as('admin'), other.me.uid)).rejects.toEqual(code('conflict'))
  })
})

describe('권한이 커지는 길', () => {
  it('최고 관리자도 빠른 가입 회원을 관리자로 만들지 못한다', async () => {
    const { me } = await join()
    for (const role of ['admin', 'superAdmin'] as const) await expect(world.as('superAdmin').adminSetRole(me.uid, role, '사유')).rejects.toEqual(code('conflict'))
    await expect(sql`update private.members set role = 'admin' where uid = ${me.uid}`).rejects.toThrow('관리자로 지정할 수 없습니다')
  })

  it('익명 계정에 이메일과 비밀번호를 붙여도 간편번호를 건너뛰는 로그인이 생기지 않는다', async () => {
    const { me } = await join()
    const email = `${crypto.randomUUID()}@example.com`
    expect((await secret.auth.admin.updateUserById(me.uid, { email, email_confirm: true })).error).toBeNull()
    expect((await secret.auth.admin.updateUserById(me.uid, { password: PASSWORD })).error).toBeNull()
    await sql`update auth.users set is_anonymous = false where id = ${me.uid}`
    const client = device()
    expect((await client.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull()
    await expect(apiOf(client).me()).rejects.toEqual(code('forbidden'))
    await expect(apiOf(client).listDefects()).rejects.toEqual(code('forbidden'))
  })

  it('가입 정보나 토큰의 내용으로 회원에게 연결되지 않는다', async () => {
    const { me } = await join()
    const client = device()
    await client.auth.signInAnonymously({ options: { data: { uid: me.uid, unit: { dong: 101, ho: 1203 }, role: 'superAdmin' } } })
    await expect(apiOf(client).me()).rejects.toEqual(code('forbidden'))
  })

  it('한 주소에서 한 시간에 30번 넘게 신청하지 못한다', async () => {
    await apply()
    await sql`insert into private.quick_tries (kind, target, ip) select 'apply', '', t.ip from private.quick_tries t, generate_series(1, 29)`
    expect((await (await anonymous()).rpc('quick_request', { ...mine, nickname: '더' })).error?.code).toBe('PT429')
  })

  it('이메일 가입은 전과 같이 된다', async () => {
    const { client } = await newAccount('새사람', { unit: { dong: 101, ho: 1203, planType: '74A' }, relation: '카페 닉네임', quickCode: '1234' })
    await expect(createSupabaseApi(client).me()).resolves.toMatchObject({ name: '새사람', relation: '가족', quickCode: null, approval: 'pending' })
  })
})
