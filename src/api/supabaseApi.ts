import type { SupabaseClient } from '@supabase/supabase-js'
import { PLAN_TYPES, type PlanType } from '../domain/types'
import { ApiError, type ApiErrorCode } from './ApiError'
import type { Api, Me } from './types'

/** supabase/migrations의 함수가 내는 코드. 나머지 오류에는 SQL이 섞일 수 있어 내용을 화면에 옮기지 않는다. */
const ownCodes: Record<string, ApiErrorCode> = {
  PT400: 'invalid',
  PT401: 'unauthenticated',
  PT403: 'forbidden',
  PT404: 'not_found',
  PT409: 'conflict',
  PT429: 'unavailable',
}
/** 로그인하지 않았거나(42501) 토큰이 만료, 위조된 경우(PGRST30x) */
const signedOutCodes = ['42501', 'PGRST301', 'PGRST302', 'PGRST303']

function toApiError({ code, message }: { code: string; message: string }): ApiError {
  if (Object.hasOwn(ownCodes, code)) return new ApiError(ownCodes[code], message)
  if (signedOutCodes.includes(code)) return new ApiError('unauthenticated', '다시 로그인해 주세요.')
  if (code.startsWith('22')) return new ApiError('invalid', '입력 값이 올바르지 않습니다.')
  return new ApiError('unavailable', '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
}

const notReady = () => Promise.reject(new ApiError('unavailable', '사진과 도면은 아직 연결하지 않았습니다.'))

type Watch = {
  /** 내 정보를 읽을 때마다 부른다. */
  onMe?: (me: Me) => void
  /** 권한이 없다는 답을 받았을 때 부른다. 그사이 정지되거나 역할이 바뀌었을 수 있다. */
  onDenied?: () => void
}

/**
 * 실제 서버. 권한은 모두 DB 함수(supabase/migrations)가 판단하고 여기서는 부르기만 한다.
 * 이 파일을 거치지 않고 공개 키로 직접 불러도 결과가 같아야 한다.
 */
export function createSupabaseApi(client: SupabaseClient, { onMe, onDenied }: Watch = {}): Api {
  const call = async <T>(name: string, args?: object): Promise<T> => {
    const { data, error } = await client.rpc(name, args)
    if (!error) return data as T
    const failure = toApiError(error)
    if (name !== 'me' && (failure.code === 'forbidden' || failure.code === 'unauthenticated')) onDenied?.()
    throw failure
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

    adminMembers: () => call('admin_members'),
    adminApproveMember: (target, seen) => call('admin_approve_member', { target, seen }),
    adminRejectMember: (target, reason) => call('admin_reject_member', { target, reason }),
    adminSuspendMember: (target, reason) => call('admin_suspend_member', { target, reason }),
    adminRestoreMember: (target) => call('admin_restore_member', { target }),
    adminMoveOutMember: (target, reason) => call('admin_move_out_member', { target, reason }),
    adminSetRole: (target, role, reason) => call('admin_set_role', { target, role, reason }),
    adminUnits: () => call('admin_units'),
    adminSetUnitPlan: (target, planType, mirrored, isWholeLine) =>
      call('admin_set_unit_plan', { target, plan_type: planType, mirrored, whole_line: isWholeLine }),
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
    setDefectStatus: (target, status, donePhotoId) => (donePhotoId === undefined ? call('set_defect_status', { target, status }) : notReady()),
    deleteDefect: (target) => call('delete_defect', { target }),
    restoreDefect: (target) => call('restore_defect', { target }),
    markSame: (target, hasSame) => call('mark_same', { target, has_same: hasSame }),

    adminSummary: () => call('admin_summary'),
    adminCommon: () => call('admin_common'),
    adminReviewCommon: (target, version, isApproved, reason) => call('admin_review_common', { target, version, is_approved: isApproved, reason }),
    adminDefects: () => call('admin_defects'),
    adminStats: () => call('admin_stats'),

    // 아래는 사진과 도면 파일을 둘 곳(R2)을 만든 뒤 연결한다. 화면은 PhotosReadyContext를 보고 사진 단계를 감춘다.
    floorplan: async () => null,
    adminFloorplans: async () => PLAN_TYPES.map((type) => ({ type, plan: null })),
    listWaitingPhotos: async () => [],
    uploadPhoto: notReady,
    dropWaitingPhotos: notReady,
    photoUrl: notReady,
    adminSetFloorplan: notReady,
  }
}
