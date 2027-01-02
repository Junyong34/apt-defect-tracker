// @vitest-environment node
import { expect, it } from 'vitest'
import { describeContactContract } from '../api/contactContract'
import { describeDefectContract } from '../api/defectContract'
import { describeEraseContract } from '../api/eraseContract'
import { describeFloorplanContract } from '../api/floorplanContract'
import { describeMemberContract, type Who } from '../api/memberContract'
import { describeMoveInGuideContract } from '../api/moveInGuideContract'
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
describeContactContract('초안용 가짜 서버', createWorld)
describeMoveInGuideContract('초안용 가짜 서버', createWorld)
describeEraseContract('초안용 가짜 서버', createWorld)

it('도면의 방 이름은 모두 등록할 수 있는 공간이다', () => {
  for (const { name } of demoFloorplan('74A')!.rooms) expect(UNIT_SPACES).toContain(name)
})
