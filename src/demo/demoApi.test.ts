// @vitest-environment node
import { describe, it } from 'vitest'
import { describeApiContract, type Who } from '../api/apiContract'
import { createDemoApi } from './demoApi'
import { createDemoDb, demoUids } from './fixtures'

describeApiContract('초안용 가짜 서버', () => {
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
})

/** 서버가 없어 지금은 시험할 수 없는 것. Worker를 만들 때 하나씩 실제 시험으로 바꾼다. */
describe('서버를 만든 뒤 반드시 채울 시험', () => {
  it.todo('로그인 전 호수 조회(lookupUnit)는 IP별로 횟수를 제한하고, 타입 말고는 아무것도 돌려주지 않는다')
  it.todo('위의 권한 약속을 로컬 서버와 DB에 그대로 돌린다')
  it.todo('토큰이 없거나 만료, 위조, 다른 Supabase 프로젝트 것이면 401')
  it.todo('서명 방식을 none이나 HS256으로 바꾼 토큰은 401')
  it.todo('승인 상태와 역할은 토큰이 아니라 DB에서 읽는다')
  it.todo('등록하지 않은 /api 주소는 기본 거부한다')
  it.todo('검색어, id, 정렬 값에 SQL을 넣어도 조회 범위가 넓어지지 않는다')
  it.todo('공개 키나 다른 회원의 토큰으로 표와 사진 저장소를 직접 불러도 거절된다(모든 표에 RLS)')
  it.todo('사진 저장소 주소로 직접 열 수 없고 사진은 서버의 권한 검사를 지나야만 나온다')
  it.todo('사진과 개인 자료 응답은 공용 캐시에 남지 않는다(Cache-Control: private, no-store)')
  it.todo('다른 사이트에서 보낸 요청(CORS, CSRF)을 거절한다')
  it.todo('본문과 사진 크기 제한을 넘으면 저장하기 전에 끊는다')
  it.todo('동·호수 조회, 가입, 업로드를 짧은 시간에 되풀이하면 429')
  it.todo('동시에 등록해도 하자 번호가 겹치지 않고, 동시에 정지해도 마지막 관리자가 남는다')
  it.todo('글과 사진을 지워도 DB 행과 사진 파일은 그대로 있고 deletedOn만 바뀐다. 서버 코드에 DELETE 문과 파일 삭제가 없다')
  it.todo('오류 응답과 로그에 토큰, SQL, 개인정보가 나오지 않는다')
})
