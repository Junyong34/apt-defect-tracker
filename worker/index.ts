import { assertJpeg, MAX_PHOTO_BYTES } from '../src/domain/validate'
import { adminPage } from './missingPage'

/** R2에서 쓰는 기능만 적는다. 삭제는 DB가 이미 지운 사진에만 쓴다. */
export type PhotoBucket = {
  put(key: string, body: ArrayBuffer, options: { onlyIf: { etagDoesNotMatch: string }; httpMetadata: { contentType: string } }): Promise<object | null>
  get(key: string): Promise<{ body: ReadableStream; size: number } | null>
  /** 한 번에 1,000개까지. 없는 파일은 그냥 넘어간다. */
  delete(keys: string[]): Promise<void>
}
export type Env = {
  PHOTOS: PhotoBucket
  ASSETS: { fetch(request: Request): Promise<Response> }
  /** 둘 다 공개 값이다. Worker에는 비밀 키를 두지 않는다. */
  VITE_SUPABASE_URL: string
  VITE_SUPABASE_PUBLISHABLE_KEY: string
}

/** 화면에 그대로 보여도 되는 실패. code는 DB 함수가 내는 것과 같은 모양이다. */
class Refusal extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const baseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
}
const json = (status: number, body: object) => Response.json(body, { status, headers: baseHeaders })
const keyOf = (id: string) => `photos/${id}`

/** 다른 사이트의 화면에서 보낸 요청을 막는다. CORS 허락도 하지 않으므로 답을 읽지도 못한다. */
function assertSameSite(request: Request) {
  const from = request.headers.get('Sec-Fetch-Site')
  const origin = request.headers.get('Origin')
  const isSame = from ? from === 'same-origin' : !origin || origin === new URL(request.url).origin
  if (!isSame) throw new Refusal(403, '권한이 없습니다.')
}

/** 요청한 사람의 토큰으로 DB 함수를 부른다. 권한은 DB가 판단하고, 허락하지 않으면 여기서 멈춘다. */
async function ask(env: Env, authorization: string, name: string, args: object): Promise<unknown> {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (response.ok) return response.status === 204 ? null : response.json()
  const { code, message } = (await response.json()) as { code?: unknown; message?: unknown }
  // PT는 우리 함수가 화면에 보여주려고 만든 문장이다. 나머지에는 SQL이 섞일 수 있어 옮기지 않는다.
  if (typeof code === 'string' && /^PT4\d\d$/.test(code)) throw new Refusal(Number(code.slice(2)), String(message))
  if (response.status === 401) throw new Refusal(401, '다시 로그인해 주세요.')
  throw new Error(name)
}

const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value)

/** DB가 준 값만 파일 이름으로 쓴다. 모양이 다르면 허락하지 않은 것으로 본다. */
async function askId(env: Env, authorization: string, name: string, args: object): Promise<string> {
  const id = await ask(env, authorization, name, args)
  if (!isId(id)) throw new Error(name)
  return id
}

async function upload(request: Request, env: Env, authorization: string): Promise<Response> {
  // 본문을 읽기 전에 거른다. 적힌 길이보다 긴 본문은 Cloudflare가 자른다.
  const length = request.headers.get('Content-Length')
  if (!length || !/^\d+$/.test(length)) throw new Refusal(411, '사진 크기를 알 수 없습니다.')
  if (Number(length) > MAX_PHOTO_BYTES) throw new Refusal(413, '사진 용량이 너무 큽니다.')
  const file = await request.blob()
  await assertJpeg(file).catch(() => {
    throw new Refusal(400, 'JPEG 사진만 올릴 수 있습니다.')
  })

  const isWaiting = new URL(request.url).searchParams.get('waiting') === '1'
  const id = await askId(env, authorization, 'begin_photo', { bytes: file.size, is_waiting: isWaiting })
  const saved = await env.PHOTOS.put(keyOf(id), await file.arrayBuffer(), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'image/jpeg' } })
  if (!saved) throw new Error('이미 있는 파일')
  try {
    await ask(env, authorization, 'finish_photo', { target: id })
  } catch (cause) {
    // 올리는 사이 회원이 완전 삭제되었을 수 있다. 쓸 수 없는 사진이므로 방금 저장한 파일을 남기지 않는다.
    if (cause instanceof Refusal) await env.PHOTOS.delete([keyOf(id)])
    throw cause
  }
  return json(201, { id })
}

async function open(target: string, env: Env, authorization: string): Promise<Response> {
  const id = await askId(env, authorization, 'open_photo', { target })
  const file = await env.PHOTOS.get(keyOf(id))
  if (!file) throw new Refusal(404, '없는 사진입니다.')
  return new Response(file.body, { headers: { ...baseHeaders, 'Content-Type': 'image/jpeg', 'Content-Length': String(file.size) } })
}

const MAX_DELETES = 1000
/** 완전 삭제한 회원의 사진 파일을 지운다. 무엇을 지울지는 DB만 정하고, 요청에 적힌 값은 보지 않는다. */
async function sweep(env: Env, authorization: string): Promise<Response> {
  const ids = await ask(env, authorization, 'admin_erased_photos', {})
  if (!Array.isArray(ids) || !ids.every(isId)) throw new Error('admin_erased_photos')
  const batch = ids.slice(0, MAX_DELETES)
  if (batch.length > 0) {
    await env.PHOTOS.delete(batch.map(keyOf))
    // 파일을 지운 뒤에 목록에서 뺀다. 중간에 끊기면 다음에 다시 지운다.
    await ask(env, authorization, 'admin_forget_erased_photos', { ids: batch })
  }
  return json(200, { left: ids.length - batch.length })
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  assertSameSite(request)
  const { pathname } = new URL(request.url)
  const photo = pathname.match(/^\/api\/photos\/([\w-]{1,64})$/)?.[1]
  const isUpload = request.method === 'POST' && pathname === '/api/photos'
  const isOpen = request.method === 'GET' && photo !== undefined
  const isSweep = request.method === 'POST' && pathname === '/api/erased-photos'
  if (!isUpload && !isOpen && !isSweep) throw new Refusal(404, '없는 주소입니다.')

  // 쿠키는 보지 않는다. 토큰을 직접 붙인 요청만 받아야 다른 사이트가 대신 보낼 수 없다.
  const authorization = request.headers.get('Authorization')
  if (!authorization || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) throw new Refusal(401, '로그인이 필요합니다.')
  if (isSweep) return sweep(env, authorization)
  return isUpload ? upload(request, env, authorization) : open(photo!, env, authorization)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/assets/AdminApp-')) return adminPage(request, env.ASSETS)
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try {
      return await handleApi(request, env)
    } catch (cause) {
      // 무엇이 실패했는지는 남기지 않는다. 주소와 헤더에 사진 id와 토큰이 있다.
      if (cause instanceof Refusal) return json(cause.status, { code: `PT${cause.status}`, message: cause.message })
      return json(503, { code: 'PT503', message: '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' })
    }
  },
}
