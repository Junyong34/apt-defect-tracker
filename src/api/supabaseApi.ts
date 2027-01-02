import type { SupabaseClient } from '@supabase/supabase-js'
import { PLAN_TYPES, type Floorplan, type PlanType } from '../domain/types'
import { assertJpeg } from '../domain/validate'
import { ApiError, type ApiErrorCode } from './ApiError'
import { readPlanImages, savePlanImages, type PlanImages } from './floorplanCache'
import type { Api, CommonFilter, DefectFilter, LogFilter, Me, MemberFilter, UnitFilter } from './types'

/** supabase/migrations의 함수가 내는 코드. 나머지 오류에는 SQL이 섞일 수 있어 내용을 화면에 옮기지 않는다. */
const ownCodes: Record<string, ApiErrorCode> = {
  PT400: 'invalid',
  PT401: 'unauthenticated',
  PT403: 'forbidden',
  PT404: 'not_found',
  PT409: 'conflict',
  PT411: 'invalid',
  PT413: 'invalid',
  PT429: 'unavailable',
}
/** 로그인하지 않았거나(42501) 토큰이 만료, 위조된 경우(PGRST30x) */
const signedOutCodes = ['42501', 'PGRST301', 'PGRST302', 'PGRST303']

/** DB까지 가지 못하고 중간에서 끊긴 답에는 code가 없다. */
export function toApiError({ code = '', message }: { code?: string; message: string }): ApiError {
  if (Object.hasOwn(ownCodes, code)) return new ApiError(ownCodes[code], message)
  if (signedOutCodes.includes(code)) return new ApiError('unauthenticated', '다시 로그인해 주세요.')
  if (code.startsWith('22')) return new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  return new ApiError('unavailable', '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
}

const jpegUrl = (base64: string) => `data:image/jpeg;base64,${base64}`
async function toBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await new Response(file).arrayBuffer())
  let text = ''
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192))
  return btoa(text)
}

async function readFailure(response: Response | null): Promise<{ code: string; message: string }> {
  const body: unknown = await response?.json().catch(() => null)
  if (typeof body === 'object' && body && 'code' in body && 'message' in body) return { code: String(body.code), message: String(body.message) }
  // Worker까지 가지 못하고 Cloudflare가 막은 답이다. 무료 한도는 한국 시각 오전 9시에 새로 시작한다.
  if (response?.status === 429) return { code: 'PT429', message: '오늘 사진을 주고받을 수 있는 양을 다 썼습니다. 오전 9시 이후에 다시 시도해 주세요.' }
  return { code: '', message: '' }
}

/** 고르지 않은 조건은 DB에 null로 보낸다. 빠뜨리면 DB가 함수를 찾지 못한다. */
type Loose<T> = { [K in keyof T]: T[K] | null }

type Watch = {
  /** 내 정보를 읽을 때마다 부른다. */
  onMe?: (me: Me) => void
  /** 권한이 없다는 답을 받았을 때 부른다. 그사이 정지되거나 역할이 바뀌었을 수 있다. */
  onDenied?: () => void
  /** 사진 Worker에 보내는 길. 시험에서만 바꾼다. */
  send?: (path: string, init: RequestInit) => Promise<Response>
}

/**
 * 실제 서버. 권한은 모두 DB 함수(supabase/migrations)가 판단하고 여기서는 부르기만 한다.
 * 이 파일을 거치지 않고 공개 키로 직접 불러도 결과가 같아야 한다.
 */
export function createSupabaseApi(client: SupabaseClient, { onMe, onDenied, send = (path, init) => fetch(path, init) }: Watch = {}): Api {
  const reportDenied = ({ code }: ApiError) => {
    if (code === 'forbidden' || code === 'unauthenticated') onDenied?.()
  }

  const call = async <T>(name: string, args?: object): Promise<T> => {
    const { data, error } = await client.rpc(name, args)
    if (!error) return data as T
    const failure = toApiError(error)
    if (name !== 'me') reportDenied(failure)
    throw failure
  }

  /** 사진 파일은 DB가 아니라 worker/index.ts가 주고받는다. 권한은 그쪽도 같은 DB 함수에 묻는다. */
  const sendPhoto = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const { data } = await client.auth.getSession()
    if (!data.session) throw toApiError({ code: 'PT401', message: '로그인이 필요합니다.' })
    const response = await send(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${data.session.access_token}` } }).catch(() => null)
    if (response?.ok) return response
    const failure = toApiError(await readFailure(response))
    reportDenied(failure)
    throw failure
  }

  // 목록과 상세를 오갈 때마다 다시 받지 않게 둔다. 다른 사람이 로그인하면 비운다.
  let photos = { uid: '', urls: new Map<string, Promise<string>>() }
  const photoUrl = async (id: string): Promise<string> => {
    const uid = (await client.auth.getSession()).data.session?.user.id ?? ''
    if (photos.uid !== uid) {
      for (const url of photos.urls.values()) url.then(URL.revokeObjectURL, () => undefined)
      photos = { uid, urls: new Map() }
    }
    const { urls } = photos
    const saved = urls.get(id)
    if (saved) return saved
    const loading = sendPhoto(`/api/photos/${encodeURIComponent(id)}`).then(async (response) => URL.createObjectURL(await response.blob()))
    urls.set(id, loading)
    // 실패는 남기지 않아야 다시 열 때 새로 받는다.
    loading.catch(() => urls.delete(id))
    return loading
  }

  const floorplan = async (type: PlanType): Promise<Floorplan | null> => {
    const saved = await readPlanImages(type)
    const found = await call<(Omit<Floorplan, 'image' | 'mirroredImage'> & { version: string } & Partial<PlanImages>) | null>('floorplan', {
      plan_type: type,
      known: saved?.version ?? null,
    })
    if (!found) return null
    const { version, image, mirroredImage, ...plan } = found
    // 그림이 빠진 답은 받아 둔 것이 지금 도면과 같다는 뜻이다.
    const images = image && mirroredImage ? { version, image, mirroredImage } : saved
    if (images && images !== saved) await savePlanImages(type, images)
    return { ...plan, image: images && jpegUrl(images.image), mirroredImage: images && jpegUrl(images.mirroredImage) }
  }

  return {
    me: async () => {
      const me = await call<Me>('me')
      onMe?.(me)
      return me
    },
    lookupUnit: async ({ dong, ho }) => {
      const found = await call<{ planType: PlanType | null } | null>('lookup_unit', { dong, ho })
      if (!found) throw new ApiError('not_found', '단지에 없는 동·호수입니다.')
      return found
    },
    requestUnit: (request) => call('request_unit', { request }),
    household: () => call('household'),
    listContacts: () => call('list_contacts'),
    listMoveInGuide: () => call('list_move_in_guide'),
    adminCreateContact: (input) => call('admin_create_contact', { input }),
    adminUpdateContact: (target, input) => call('admin_update_contact', { target, input }),
    adminDeleteContact: (target) => call('admin_delete_contact', { target }),
    setDirection: (mirrored) => call('set_direction', { mirrored }),

    adminMemberPage: ({ isWaiting = false, state = null, words = '' }: Loose<MemberFilter>, page) => call('admin_member_page', { is_waiting: isWaiting, state, words, page }),
    adminMembers: () => call('admin_members'),
    adminApproveMember: (target, seen) => call('admin_approve_member', { target, seen }),
    adminRejectMember: (target, reason) => call('admin_reject_member', { target, reason }),
    adminSuspendMember: (target, reason) => call('admin_suspend_member', { target, reason }),
    adminRestoreMember: (target) => call('admin_restore_member', { target }),
    adminMoveOutMember: (target, reason) => call('admin_move_out_member', { target, reason }),
    adminSetRole: (target, role, reason) => call('admin_set_role', { target, role, reason }),
    adminErasePreview: (target) => call('admin_erase_preview', { target }),
    adminEraseMember: (target, typedName, seen, keepShared) => call('admin_erase_member', { target, typed_name: typedName, seen, keep_shared: keepShared }),
    adminErasedPhotos: () => call('admin_erased_photos'),
    adminSweepPhotos: async () => {
      // 한 번에 지울 수 있는 수가 정해져 있어 남은 것이 없을 때까지 되풀이한다.
      let left = 1
      while (left > 0) left = ((await (await sendPhoto('/api/erased-photos', { method: 'POST' })).json()) as { left: number }).left
    },
    adminDongs: () => call('admin_dongs'),
    adminUnitPage: ({ dong = null, ho = '', isUncheckedOnly = false }: Loose<UnitFilter>, page) => call('admin_unit_page', { dong, ho, is_unchecked_only: isUncheckedOnly, page }),
    adminUnits: () => call('admin_units'),
    adminSetUnitPlan: (target, planType, mirrored, isWholeLine) =>
      call('admin_set_unit_plan', { target, plan_type: planType, mirrored, whole_line: isWholeLine }),
    adminLogPage: ({ action = null, words = '', targetUid = null }: Loose<LogFilter>, page) => call('admin_log_page', { action, words, target: targetUid, page }),
    adminLogs: () => call('admin_logs'),

    listDefects: () => call('list_defects'),
    listCommon: () => call('list_common'),
    listType: () => call('list_type'),
    listMyPosts: () => call('list_my_posts'),
    listDeleted: () => call('list_deleted'),
    getDefect: (target) => call('get_defect', { target }),
    createDefect: (input) => call('create_defect', { input }),
    createCommon: (input) => call('create_common', { input }),
    createType: (input) => call('create_type', { input }),
    updateDefect: (target, input) => call('update_defect', { target, input }),
    setDefectStatus: (target, status, donePhotoId) => call('set_defect_status', { target, status, done_photo: donePhotoId ?? null }),
    deleteDefect: (target) => call('delete_defect', { target }),
    restoreDefect: (target) => call('restore_defect', { target }),
    markSame: (target, hasSame) => call('mark_same', { target, has_same: hasSame }),

    adminSummary: () => call('admin_summary'),
    adminDefectPage: ({ status = null, dong = null, trade = null, words = '' }: Loose<DefectFilter>, page) => call('admin_defect_page', { status, dong, trade, words, page }),
    adminCommonPage: ({ isWaiting = false, status = null, scope = null, words = '' }: Loose<CommonFilter>, page) => call('admin_common_page', { is_waiting: isWaiting, status, scope, words, page }),
    adminCommon: () => call('admin_common'),
    adminReviewCommon: (target, version, isApproved, reason) => call('admin_review_common', { target, version, is_approved: isApproved, reason }),
    adminDefects: () => call('admin_defects'),
    adminStats: () => call('admin_stats'),

    floorplan,
    adminFloorplans: async () => {
      const registered = await call<PlanType[]>('admin_floorplans')
      return Promise.all(PLAN_TYPES.map(async (type) => ({ type, plan: registered.includes(type) ? await floorplan(type) : null })))
    },
    adminSetFloorplan: async (type, image, mirroredImage) =>
      call('admin_set_floorplan', { plan_type: type, image: await toBase64(image), mirrored_image: await toBase64(mirroredImage) }),

    uploadPhoto: async (file, isWaiting = false) => {
      await assertJpeg(file)
      const response = await sendPhoto(`/api/photos${isWaiting ? '?waiting=1' : ''}`, { method: 'POST', body: file })
      return ((await response.json()) as { id: string }).id
    },
    listWaitingPhotos: () => call('list_waiting_photos'),
    dropWaitingPhotos: (ids) => call('drop_waiting_photos', { ids }),
    photoUrl,
  }
}
