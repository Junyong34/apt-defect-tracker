import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import postgres from 'postgres'
import { planBytes } from '../../src/api/floorplanContract'
import type { Who } from '../../src/api/memberContract'
import type { PhotoWorld } from '../../src/api/photoContract'
import { createSupabaseApi } from '../../src/api/supabaseApi'
import { getPlatformProxy } from 'wrangler'
import worker, { type Env } from '../../worker/index'

type Status = Record<'DB_URL' | 'API_URL' | 'PUBLISHABLE_KEY' | 'SECRET_KEY' | 'JWT_SECRET' | 'MAILPIT_URL', string>
export const local: Status = JSON.parse(execFileSync('npx', ['supabase', 'status', '--output', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
// 이 시험은 표를 비운다. 연결된 실제 프로젝트에서 절대 돌지 않게 한다.
if (new URL(local.DB_URL).hostname !== '127.0.0.1' || new URL(local.API_URL).hostname !== '127.0.0.1') throw new Error('시험용 Supabase가 아닙니다.')

export const sql = postgres(local.DB_URL, { onnotice: () => {} })

/** 기기 하나. 저장소를 나눠야 서로의 로그인이 섞이지 않는다. */
export const device = (key = local.PUBLISHABLE_KEY): SupabaseClient =>
  createClient(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
export const secret = device(local.SECRET_KEY)

/** wrangler.jsonc에 적힌 버킷을 이 컴퓨터에 만든 것. 실제 R2에는 닿지 않는다. */
const platform = await getPlatformProxy<Env>({ persist: false, envFiles: [], remoteBindings: false })
export const bucket = platform.env.PHOTOS
const env: Env = { ...platform.env, PHOTOS: bucket, VITE_SUPABASE_URL: local.API_URL, VITE_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY }
export const closeAll = () => Promise.all([sql.end(), platform.dispose()])

/** 사진 Worker에 보내는 요청 */
export function send(path: string, init: RequestInit = {}, on: Partial<Env> = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  // 실제로는 브라우저와 Cloudflare가 채운다.
  if (init.body instanceof Blob && !headers.has('Content-Length')) headers.set('Content-Length', String(init.body.size))
  return worker.fetch(new Request(`https://site.example${path}`, { ...init, headers }), { ...env, ...on })
}
export const jpeg = (size = 4) => {
  const bytes = new Uint8Array(size)
  bytes.set([0xff, 0xd8, 0xff, 0xe0])
  return new Blob([bytes], { type: 'image/jpeg' })
}

export const PASSWORD = 'long-enough-password'

/** 이메일까지 확인된 계정을 만들고 로그인한다. 회원 표에는 아직 없다. */
export async function newAccount(name = '새사람', data: object = {}) {
  const email = `${crypto.randomUUID()}@example.com`
  const { data: made, error } = await secret.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { name, ...data } })
  if (error) throw error
  // 인증하는 순간 그 전의 비밀번호는 버려지므로(guard_account) 인증한 뒤에 정한다.
  const updated = await secret.auth.admin.updateUserById(made.user.id, { password: PASSWORD })
  if (updated.error) throw updated.error
  const client = device()
  const signedIn = await client.auth.signInWithPassword({ email, password: PASSWORD })
  if (signedIn.error) throw signedIn.error
  return { uid: made.user.id, email, client, token: signedIn.data.session.access_token }
}

const people = {
  unverified: { name: '미인증', approval: 'pending', request: [101, 1301] },
  pending: { name: '최서연', approval: 'pending', request: [101, 1301] },
  rejected: { name: '정우진', approval: 'rejected', request: [105, 1101] },
  suspended: { name: '한지우', approval: 'suspended', unit: [103, 302] },
  suspendedAdmin: { name: '정지된 관리자', approval: 'suspended', role: 'admin' },
  residentA: { name: '김하늘', unit: [101, 1203] },
  spouseA: { name: '이바다', unit: [101, 1203] },
  residentB: { name: '박도윤', unit: [101, 1204] },
  otherType: { name: '오세린', unit: [104, 502] },
  /** B와 타입이 같고 A, B가 아닌 집 */
  neighbor: { name: '송은채', unit: [102, 705] },
  admin: { name: '윤지호', role: 'admin' },
  superAdmin: { name: '배시우', role: 'superAdmin' },
} as const satisfies Record<Exclude<Who, 'signedOut'> | 'neighbor', object>
type Person = { name: string; approval?: string; role?: string; unit?: readonly [number, number]; request?: readonly [number, number] }

const accounts: Record<string, Awaited<ReturnType<typeof newAccount>>> = {}
/** 한 번 만든 계정은 다시 쓰고, 완전 삭제 시험이 지운 계정만 새로 만든다. */
async function createAccounts() {
  const left = (await sql`select id from auth.users where id in ${sql(['00000000-0000-0000-0000-000000000000', ...Object.values(accounts).map(({ uid }) => uid)])}`).map(({ id }) => id)
  const missing = Object.entries(people).filter(([who]) => !left.includes(accounts[who]?.uid))
  await Promise.all(missing.map(async ([who, { name }]) => {
    accounts[who] = await newAccount(name)
  }))
  const all = { ...accounts }
  // 인증 전에는 로그인할 수 없으므로, 로그인한 뒤에 인증을 거둔다.
  await sql`update auth.users set email_confirmed_at = null where id = ${all.unverified.uid}`
  return all
}

/** 표를 비우고 초안의 가짜 자료와 같은 사람과 호수를 넣는다. */
export async function createWorld(): Promise<PhotoWorld & { token: (who: Exclude<Who, 'signedOut'>) => string; client: (who: Exclude<Who, 'signedOut'>) => SupabaseClient }> {
  const all = await createAccounts()
  const ids = await sql.begin(async (tx) => {
    await tx`truncate private.members, private.units, private.logs, private.lookup_hits, private.defects, private.defect_changes, private.floorplans, private.photos, private.erased_photos, private.quick_accounts, private.quick_devices, private.quick_tries, private.contacts, private.move_in_guide`
    await tx`insert into private.contacts (category, name, phone, is_main) values ('단지 생활', '하자센터', '1670-5662', true), ('단지 생활', '관리사무소', '032-555-0747', true), ('AS 콜센터', '월패드', '1599-8866', false)`
    await tx`insert into private.move_in_guide (no, chapter, title, pages, body) values (2, '이사', '사다리차', '5, 6', '저층은 확인'), (1, '입주 준비', '구비서류', '3', '본인 | 신분증')`
    await tx`insert into private.units (dong, ho, plan_type, mirrored, orientation_checked) values
      (101, 1203, '74A', false, true), (101, 1204, '74A', true, true), (102, 705, '74A', false, true), (104, 502, '59A', false, true),
      (101, 1301, '74A', true, false), (105, 1101, '84A', false, false), (103, 302, null, false, true), (101, 1103, '74A', false, true), (102, 1203, '74A', false, true)`
    const plan = Buffer.from(planBytes(800, 500))
    await tx`insert into private.floorplans (plan_type, width, height, view, rooms, image, mirrored_image)
      values ('74A', 800, 500, '[0, 0, 800, 500]', '[{"name": "거실", "rects": [[440, 120, 640, 490]]}]', ${plan}, ${plan})`
    for (const [who, person] of Object.entries(people) as [string, Person][]) {
      const [dong, ho] = person.unit ?? [null, null]
      const request = person.request ? { dong: person.request[0], ho: person.request[1], planType: '74A', mirrored: false } : null
      await tx`insert into private.members (uid, name, relation, role, approval, unit_id, unit_request) values (
        ${all[who].uid}, ${person.name}, '소유자', ${person.role ?? 'resident'}, ${person.approval ?? 'approved'},
        (select id from private.units where dong = ${dong} and ho = ${ho}), ${request && tx.json(request)})`
    }
    const [row] = await tx`select id from private.units where dong = 101 and ho = 1203`
    // 등록일을 지난날로 두려고 함수를 거치지 않고 넣는다.
    const add = async (who: keyof typeof people, scope: string, no: number, review: string | null = null) => {
      const [made] = await tx`
        insert into private.defects (scope, no, unit_id, author_uid, plan_type, space, part, symptom, note, found_on, review, review_reason, created_on, updated_on)
        select ${scope}, ${no}, case when ${scope} <> 'common' then m.unit_id end, m.uid, case when ${scope} = 'type' then '74A' end,
          ${scope === 'common' ? '주차장' : '거실'}, '벽', '긁힘', ${`${who}의 글`}, '2026-01-01', ${review}, ${review === 'rejected' ? '사유' : ''}, '2026-01-02', '2026-01-02'
        from private.members m where m.uid = ${all[who].uid} returning id`
      return made.id as string
    }
    const addPhoto = async (who: keyof typeof people, defectId: string) => {
      const [{ id }] = await tx`insert into private.photos (owner_uid, defect_id, bytes, is_waiting, is_stored) values (${all[who].uid}, ${defectId}, 4, false, true) returning id`
      await tx`update private.defects set photos = ${tx.json([{ id, kind: 'far', mark: null }])} where id = ${defectId}`
      await tx`delete from private.defect_changes where defect_id = ${defectId} and old is not null`
      await bucket.put(`photos/${id}`, await jpeg().arrayBuffer(), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'image/jpeg' } })
      return id as string
    }
    const made = {
      unitA: row.id as string,
      guessedUnit: { dong: 101, ho: 1301 },
      defectA: await add('residentA', 'unit', 1),
      defectB: await add('residentB', 'unit', 1),
      commonApproved: await add('residentA', 'common', 1, 'approved'),
      commonPending: await add('residentA', 'common', 2, 'pending'),
      commonRejected: await add('residentA', 'common', 3, 'rejected'),
      typeByB: await add('residentB', 'type', 1, 'approved'),
      typePending: await add('neighbor', 'type', 2, 'pending'),
    }
    return {
      ...made,
      photoA: await addPhoto('residentA', made.defectA),
      photoB: await addPhoto('residentB', made.defectB),
      pendingPhoto: await addPhoto('residentA', made.commonPending),
      typePhoto: await addPhoto('residentB', made.typeByB),
    }
  })
  const signedOut = device()
  return {
    as: (who) => createSupabaseApi(who === 'signedOut' ? signedOut : all[who].client, { send }),
    client: (who) => all[who].client,
    token: (who) => all[who].token,
    uid: { signedOut: crypto.randomUUID(), ...Object.fromEntries(Object.entries(all).map(([who, { uid }]) => [who, uid])) } as Record<Who, string>,
    ids,
  }
}
