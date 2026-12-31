// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { describeDefectContract } from '../api/defectContract'
import { describeFloorplanContract } from '../api/floorplanContract'
import { describeMemberContract, type Who } from '../api/memberContract'
import { describePhotoContract, type PhotoWorld } from '../api/photoContract'
import { UNIT_SPACES } from '../domain/types'
import { createDemoApi } from './demoApi'
import { createDemoDb, demoUids } from './fixtures'
import { demoFloorplan } from './floorplans'

const createWorld = (): PhotoWorld => {
  const db = createDemoDb()
  const base = db.members.find((m) => m.uid === demoUids.pending)!
  db.members.push(
    { ...base, uid: 'u-unverified', emailVerified: false },
    { ...base, uid: 'u-suspended-admin', role: 'admin', approval: 'suspended', unitRequest: null },
  )
  const uid: Record<Who, string> = {
    ...demoUids,
    signedOut: 'no-such-uid',
    unverified: 'u-unverified',
    suspendedAdmin: 'u-suspended-admin',
  }
  return {
    uid,
    as: (who) => createDemoApi(db, who === 'signedOut' ? null : uid[who]),
    ids: {
      unitA: 'unit-1',
      defectA: 'unit-1-1',
      defectB: 'unit-2-1',
      photoA: 'photo-unit-1-1-far',
      photoB: 'photo-unit-2-1-far',
      commonApproved: 'common-2',
      commonPending: 'common-4',
      commonRejected: 'common-6',
      typeByB: 'type-74A-1',
      typePhoto: 'photo-type-74A-1-far',
      typePending: 'type-74A-4',
      guessedUnit: { dong: 101, ho: 1301 },
      pendingPhoto: 'photo-common-4-far',
    },
  }
}

describeMemberContract('초안용 가짜 서버', createWorld)
describeDefectContract('초안용 가짜 서버', createWorld)
describeFloorplanContract('초안용 가짜 서버', createWorld)
describePhotoContract('초안용 가짜 서버', createWorld)

it('도면의 방 이름은 모두 등록할 수 있는 공간이다', () => {
  for (const { name } of demoFloorplan('74A')!.rooms) expect(UNIT_SPACES).toContain(name)
})

/** 사진을 서버에 붙일 때 하나씩 실제 시험으로 바꾼다. 회원과 하자 글은 supabase/tests에서 이미 시험한다. */
describe('사진을 서버에 붙인 뒤 반드시 채울 시험', () => {
  it.todo('사진 권한 약속(photoContract.ts)을 로컬 서버에 그대로 돌린다')
  it.todo('등록하지 않은 /api 주소는 기본 거부한다')
  it.todo('사진 저장소 주소로 직접 열 수 없고 사진은 서버의 권한 검사를 지나야만 나온다')
  it.todo('사진과 개인 자료 응답은 공용 캐시에 남지 않는다(Cache-Control: private, no-store)')
  it.todo('다른 사이트에서 보낸 요청(CORS, CSRF)을 거절한다')
  it.todo('본문과 사진 크기 제한을 넘으면 저장하기 전에 끊는다')
  it.todo('업로드를 짧은 시간에 되풀이하면 429')
  it.todo('글과 사진을 지워도 사진 파일은 그대로 있다. 서버 코드에 파일 삭제가 없다')
  it.todo('오류 응답과 로그에 토큰과 개인정보가 나오지 않는다')
})
