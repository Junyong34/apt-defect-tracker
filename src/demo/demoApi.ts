import { ApiError } from '../api/ApiError'
import type { Api, ErasePreview, Me, MemberRow, UnitStat } from '../api/types'
import { contactOf, defectTitle, lineOf, orientationLabel, roleLabel, statusLabel, todayInSeoul, unitName } from '../domain/format'
import type { ContactInput } from '../domain/contacts'
import { pageOf } from '../domain/page'
import { canDecideRequest, canDelete, canEdit, canManageMember, canMarkSame, canRead, canRestore, canSetStatus, meetsLevel, type Actor, type Level } from '../domain/policy'
import { PLAN_TYPES, type PlanType, type Defect, type DefectInput, type DefectView, type Floorplan, type Member, type Scope, type Status, type UnitLabel } from '../domain/types'
import { assertJpeg, MAX_PHOTOS, MAX_WAITING_PHOTOS, parseContactInput, parseDefectInput, parsePlanImages, parseUnitRequest, requireReason } from '../domain/validate'
import type { DemoDb } from './fixtures'
import { demoFloorplan } from './floorplans'

type Endpoints = {
  [K in keyof Api]: { needs: Level; run: (actor: Member, ...args: Parameters<Api[K]>) => ReturnType<Api[K]> }
}

const notFound = () => new ApiError('not_found', '없는 글입니다.')
/** 서버의 has_words와 같다. 띄어 쓴 낱말이 모두 들어 있어야 한다. */
const matchWords = (words = '') => {
  if (words.length > 100) throw new ApiError('invalid', '검색어는 100자까지 쓸 수 있습니다.')
  const asked = words.toLowerCase().split(/\s+/)
  return (...texts: (string | null | undefined)[]) => asked.every((word) => texts.join(' ').toLowerCase().includes(word))
}
const newId = () => crypto.randomUUID()

/**
 * 브라우저 안에서 도는 가짜 서버. 초안을 눌러 보는 용도이며 아무것도 보호하지 않는다.
 * 진짜 서버와 같은 규칙(domain/policy, domain/validate)을 써서 규칙 자체를 먼저 시험한다.
 */
export function createDemoApi(db: DemoDb, uid: string | null, onChange: () => void = () => {}): Api {
  const unitOf = (unitId: string | null) => db.units.find((unit) => unit.id === unitId) ?? null
  const findUnit = ({ dong, ho }: UnitLabel) => db.units.find((unit) => unit.dong === dong && unit.ho === ho) ?? null
  const planOf = (type: PlanType) => db.floorplans[type] ?? demoFloorplan(type)
  const memberName = (member: Member) => {
    const unit = unitOf(member.unitId) ?? member.unitRequest
    return unit ? `${member.name} (${unitName(unit)})` : member.name
  }

  const log = (actor: Member, action: string, target: string | Member, reason = '') => {
    const time = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', timeStyle: 'short' }).format(new Date())
    const isMember = typeof target !== 'string'
    db.logs.unshift({
      id: newId(),
      at: `${todayInSeoul()} ${time}`,
      actor: actor.name,
      action,
      target: isMember ? memberName(target) : target,
      targetUid: isMember ? target.uid : null,
      reason,
    })
  }

  const toMe = ({ unitId, ...member }: Member): Me => ({ ...member, unit: unitOf(unitId) })

  const asActor = (member: Member): Actor => ({ ...member, planType: unitOf(member.unitId)?.planType ?? null })

  const toView = (member: Member, { authorUid, unitId, sameUnitIds, ...defect }: Defect): DefectView => {
    const actor = asActor(member)
    const target = { ...defect, authorUid, unitId }
    return {
      ...structuredClone(defect),
      unit: defect.scope === 'unit' ? unitOf(unitId) : null,
      isMine: authorUid === actor.uid,
      canEdit: canEdit(actor, target),
      canSetStatus: canSetStatus(actor, target),
      canDelete: canDelete(actor, target),
      households: defect.scope === 'type' ? new Set([unitId, ...sameUnitIds]).size : 0,
      isMarkedSame: actor.unitId !== null && sameUnitIds.includes(actor.unitId),
      canMarkSame: canMarkSame(actor, target),
    }
  }

  const readable = (actor: Member, id: string): Defect => {
    const defect = db.defects.find((d) => d.id === id)
    if (!defect || !canRead(asActor(actor), defect)) throw notFound()
    return defect
  }

  const nameOf = (defect: Defect) => `${defect.scope === 'unit' ? unitName(unitOf(defect.unitId)!) : defect.planType ? `${defect.planType} 타입` : '공용부'} ${defect.no}번`

  const list = (actor: Member, matches: (defect: Defect) => boolean) =>
    db.defects
      .filter((defect) => canRead(asActor(actor), defect) && matches(defect))
      .sort((a, b) => b.createdOn.localeCompare(a.createdOn) || b.no - a.no)
      .map((defect) => toView(actor, defect))

  /** 본인이 올렸거나 이미 이 글에 붙어 있는 사진만 쓸 수 있다. */
  const attachPhotos = (actor: Member, defectId: string, photos: DefectInput['photos']) => {
    const stored = photos.map(({ id }) => db.photos.find((photo) => photo.id === id))
    for (const photo of stored) {
      const isFresh = photo?.defectId === null && photo.ownerUid === actor.uid
      if (!photo || !(isFresh || photo.defectId === defectId)) throw new ApiError('invalid', '사진이 올바르지 않습니다.')
    }
    // 글에서 뺀 사진도 저장소에는 남긴다. 보여줄지는 photoUrl이 글의 사진 목록으로 정한다.
    for (const photo of stored) photo!.defectId = defectId
  }

  const waitingPhotos = (actor: Member) => db.photos.filter((photo) => photo.isWaiting && photo.ownerUid === actor.uid && photo.defectId === null)

  const create = (actor: Member, scope: Scope, raw: unknown): string => {
    const unitId = scope === 'common' ? null : actor.unitId
    if (scope !== 'common' && !unitId) throw new ApiError('forbidden', '연결된 호수가 없습니다.')
    const unitType = unitOf(unitId)?.planType ?? null
    const planType = scope === 'type' ? unitType : null
    if (scope === 'type' && !planType) throw new ApiError('forbidden', '평면 타입이 확인된 뒤에 올릴 수 있습니다.')
    const today = todayInSeoul()
    const input = parseDefectInput(raw, scope, today)
    const id = newId()
    attachPhotos(actor, id, input.photos)
    const siblings = db.defects.filter((d) => d.scope === scope && (scope === 'type' ? d.planType === planType : d.unitId === unitId))
    db.defects.push({
      ...input,
      id,
      scope,
      unitId,
      planType,
      sameUnitIds: [],
      no: Math.max(0, ...siblings.map((d) => d.no)) + 1,
      authorUid: actor.uid,
      status: 'open',
      review: scope === 'unit' ? null : 'pending',
      reviewReason: '',
      version: 1,
      createdOn: today,
      updatedOn: today,
      doneOn: null,
      deletedOn: null,
    })
    return id
  }

  const findMember = (memberUid: string): Member => {
    const member = db.members.find((m) => m.uid === memberUid)
    if (!member) throw new ApiError('not_found', '없는 회원입니다.')
    return member
  }

  const assertNotLastSuperAdmin = (member: Member) => {
    const admins = db.members.filter((m) => m.role === 'superAdmin' && m.approval === 'approved')
    if (admins.length === 1 && admins[0] === member) throw new ApiError('conflict', '마지막 최고 관리자의 권한은 거둘 수 없습니다. 다른 최고 관리자를 먼저 지정해 주세요.')
  }

  const assertCanManage = (actor: Member, member: Member) => {
    if (!canManageMember(actor, member)) throw new ApiError('forbidden', '관리자와 최고 관리자는 최고 관리자만 바꿀 수 있습니다.')
  }
  const assertCanDecide = (actor: Member, member: Member) => {
    if (!canDecideRequest(actor, member)) throw new ApiError('forbidden', '본인의 신청은 다른 관리자가 처리해야 합니다.')
  }

  /** 이 신청과 호수, 닉네임이 같은 이미 승인된 빠른 가입 회원 */
  const sameQuick = (member: Member) => {
    const key = ({ name }: Member) => name.normalize('NFKC').replace(/\s/g, '').toLowerCase()
    const unit = member.quickCode && member.unitRequest && findUnit(member.unitRequest)
    return unit ? db.members.find((m) => m !== member && m.quickCode && m.unitId === unit.id && key(m) === key(member)) : undefined
  }

  /** 완전 삭제할 회원과, 언제나 지울 것(own), 다른 사람도 쓰고 있어 골라야 하는 것(shared) */
  const planErase = (memberUid: string) => {
    const member = findMember(memberUid)
    if (member.role !== 'resident') throw new ApiError('conflict', '관리자는 완전히 지울 수 없습니다. 먼저 일반 권한으로 바꿔 주세요.')
    if (member.approval === 'approved') throw new ApiError('conflict', '승인된 회원은 완전히 지울 수 없습니다. 먼저 일시 정지하거나 이사 처리해 주세요.')
    const others = (unitId: string | null) => db.members.filter((m) => m !== member && unitId !== null && m.unitId === unitId)
    const mine = db.defects.filter((d) => d.authorUid === member.uid || (d.authorUid === null && d.scope === 'unit' && d.unitId === member.unitId))
    const isShared = (d: Defect) => d.scope === 'unit' && others(d.unitId).length > 0
    const own = { posts: mine.filter((d) => !isShared(d)), photos: [] as typeof db.photos }
    const shared = { posts: mine.filter((d) => isShared(d) && d.authorUid === member.uid), photos: [] as typeof db.photos }
    const homes = new Set(shared.posts.map((d) => d.unitId))
    for (const photo of db.photos) {
      const defect = db.defects.find((d) => d.id === photo.defectId)
      const isMine = photo.ownerUid === member.uid
      if (defect && own.posts.includes(defect)) own.photos.push(photo)
      else if (isMine && !defect?.photos.some(({ id }) => id === photo.id)) own.photos.push(photo)
      else if (isMine || (defect && shared.posts.includes(defect))) {
        shared.photos.push(photo)
        if (defect?.scope === 'unit') homes.add(defect.unitId)
      }
    }
    const preview: ErasePreview = {
      posts: own.posts.length,
      photos: own.photos.length,
      sharedPosts: shared.posts.length,
      sharedPhotos: shared.photos.length,
      sharedWith: [...homes].flatMap(others).map((m) => `${m.name} (${m.relation})`),
    }
    return { member, own, shared, preview, isAlone: others(member.unitId).length === 0 }
  }

  const liveDefects = (scope: Scope) => db.defects.filter((d) => d.deletedOn === null && d.scope === scope && (scope === 'unit' || d.review === 'approved'))

  const countByStatus = (rows: Defect[]): Record<Status, number> => {
    const count = (status: Status) => rows.filter((d) => d.status === status).length
    return { open: count('open'), doing: count('doing'), done: count('done') }
  }

  const countOpenByTrade = () => {
    const counts = new Map<string, number>()
    for (const d of db.defects) {
      if (d.deletedOn !== null || d.status === 'done' || d.scope === 'type' || (d.scope === 'common' && d.review !== 'approved')) continue
      counts.set(d.trade, (counts.get(d.trade) ?? 0) + 1)
    }
    return [...counts].map(([trade, count]) => ({ trade, count })).sort((a, b) => b.count - a.count)
  }

  const memberRows = (actor: Member): MemberRow[] =>
    db.members
      .filter((m) => m.emailVerified)
      .map((m) => {
        const target = m.unitRequest ?? unitOf(m.unitId)
        const sameUnit = db.members.filter((other) => {
          const unit = unitOf(other.unitId)
          return other !== m && other.approval === 'approved' && target && unit?.dong === target.dong && unit.ho === target.ho
        })
        return { ...toMe(m), sameUnitNames: sameUnit.map((other) => `${other.name} (${other.relation})`), requestedUnit: m.unitRequest && findUnit(m.unitRequest), resetsPin: m.approval === 'pending' && Boolean(sameQuick(m)), canDecide: canDecideRequest(actor, m), canManage: canManageMember(actor, m) }
      })
  const sortedUnits = () => db.units.toSorted((a, b) => a.dong - b.dong || a.ho - b.ho)

  const findContact = (id: string) => {
    const contact = db.contacts.find((c) => c.id === id)
    if (!contact) throw new ApiError('not_found', '없는 연락처입니다.')
    return contact
  }
  const readContact = (raw: unknown, id?: string): ContactInput => {
    const input = parseContactInput(raw)
    if (input.isMain && db.contacts.filter((c) => c.isMain && c.id !== id).length >= 4) throw new ApiError('conflict', '홈에는 네 곳까지 보여줄 수 있습니다. 다른 연락처를 먼저 홈에서 빼 주세요.')
    return input
  }

  const endpoints: Endpoints = {
    listContacts: { needs: 'resident', run: async () => structuredClone(db.contacts) },
    listMoveInGuide: { needs: 'resident', run: async () => structuredClone(db.moveInGuide) },
    adminCreateContact: {
      needs: 'admin',
      run: async (actor, raw) => {
        const contact = { ...readContact(raw), id: newId() }
        db.contacts.push(contact)
        log(actor, '연락처 추가', `${contact.name} ${contact.phone}`)
        return contact.id
      },
    },
    adminUpdateContact: {
      needs: 'admin',
      run: async (actor, id, raw) => {
        const contact = findContact(id)
        const input = readContact(raw, id)
        log(actor, '연락처 수정', `${input.name} ${input.phone}`, contact.phone === input.phone ? '' : `이전 번호 ${contact.phone}`)
        Object.assign(contact, input)
      },
    },
    adminDeleteContact: {
      needs: 'admin',
      run: async (actor, id) => {
        const contact = findContact(id)
        db.contacts.splice(db.contacts.indexOf(contact), 1)
        log(actor, '연락처 삭제', `${contact.name} ${contact.phone}`)
      },
    },
    me: { needs: 'member', run: async (actor) => toMe(actor) },
    lookupUnit: {
      needs: 'public',
      run: async (_actor, { dong, ho }) => {
        const unit = findUnit({ dong, ho })
        if (!unit) throw new ApiError('not_found', '단지에 없는 동·호수입니다.')
        return { planType: unit.planType }
      },
    },
    floorplan: {
      needs: 'member',
      run: async (actor, type) => {
        // 빠른 가입은 승인되기 전에 신청한 호수의 타입만 본다.
        const isOwnType = actor.approval === 'pending' && actor.unitRequest !== null && findUnit(actor.unitRequest)?.planType === type
        return actor.quickCode && actor.approval !== 'approved' && !isOwnType ? null : planOf(type)
      },
    },

    household: {
      needs: 'resident',
      run: async (actor) =>
        db.members
          .filter((m) => actor.unitId && m.unitId === actor.unitId && m.approval === 'approved')
          .map((m) => `${m.name} (${m.relation})`),
    },
    setDirection: {
      needs: 'resident',
      run: async (actor, mirrored) => {
        if (typeof mirrored !== 'boolean') throw new ApiError('invalid', '도면 방향을 골라 주세요.')
        const unit = unitOf(actor.unitId)
        if (!unit) throw new ApiError('forbidden', '연결된 호수가 없습니다.')
        if (!unit.planType) throw new ApiError('conflict', '평면 타입이 정해진 뒤에 고를 수 있습니다.')
        if (unit.isOrientationChecked && unit.mirrored === mirrored) return
        Object.assign(unit, { mirrored, isOrientationChecked: true })
        log(actor, '도면 방향 선택', `${unitName(unit)} ${orientationLabel(mirrored)}`)
      },
    },
    requestUnit: {
      needs: 'member',
      run: async (actor, request) => {
        if (actor.approval === 'suspended') throw new ApiError('forbidden', '정지된 계정은 신청할 수 없습니다.')
        const parsed = parseUnitRequest(request)
        if (!findUnit(parsed)) throw new ApiError('invalid', '단지에 없는 동·호수입니다.')
        actor.unitRequest = parsed
        // 승인된 회원은 새 호수가 승인될 때까지 기존 호수만 쓴다.
        if (actor.approval === 'rejected') Object.assign(actor, { approval: 'pending', reason: '' })
        actor.requestedOn = todayInSeoul()
      },
    },
    listDefects: {
      needs: 'resident',
      run: async (actor) => list(actor, (d) => d.scope === 'unit' && actor.unitId !== null && d.unitId === actor.unitId),
    },
    createDefect: { needs: 'resident', run: async (actor, input) => create(actor, 'unit', input) },
    listCommon: {
      needs: 'resident',
      run: async (actor) => list(actor, (d) => d.scope === 'common' && d.review === 'approved'),
    },
    listMyPosts: {
      needs: 'resident',
      run: async (actor) => list(actor, (d) => d.scope !== 'unit' && d.authorUid === actor.uid),
    },
    listType: {
      needs: 'resident',
      run: async (actor) => {
        const { planType } = asActor(actor)
        return list(actor, (d) => d.scope === 'type' && d.review === 'approved' && planType !== null && d.planType === planType)
      },
    },
    createType: { needs: 'resident', run: async (actor, input) => create(actor, 'type', input) },
    markSame: {
      needs: 'resident',
      run: async (actor, id, hasSame) => {
        const defect = readable(actor, id)
        if (!canMarkSame(asActor(actor), defect)) throw notFound()
        // 사람이 아니라 호수로 세어, 부부가 각자 눌러도 한 세대다.
        const others = defect.sameUnitIds.filter((unitId) => unitId !== actor.unitId)
        defect.sameUnitIds = hasSame === true ? [...others, actor.unitId!] : others
      },
    },
    createCommon: { needs: 'resident', run: async (actor, input) => create(actor, 'common', input) },
    getDefect: { needs: 'resident', run: async (actor, id) => toView(actor, readable(actor, id)) },
    updateDefect: {
      needs: 'resident',
      run: async (actor, id, raw) => {
        const defect = readable(actor, id)
        if (!canEdit(asActor(actor), defect)) throw notFound()
        const input = parseDefectInput(raw, defect.scope, todayInSeoul())
        attachPhotos(actor, id, input.photos)
        Object.assign(defect, input, { updatedOn: todayInSeoul(), version: defect.version + 1 })
        // 공개된 글의 내용을 바꿔치기하지 못하게 다시 승인받는다.
        // 다른 세대가 동의한 것은 고치기 전 내용이므로 함께 지운다.
        if (defect.scope !== 'unit') Object.assign(defect, { review: 'pending', reviewReason: '', sameUnitIds: [] })
      },
    },
    deleteDefect: {
      needs: 'resident',
      run: async (actor, id) => {
        const defect = readable(actor, id)
        if (!canDelete(asActor(actor), defect)) throw notFound()
        defect.deletedOn = todayInSeoul()
        log(actor, '글 삭제', nameOf(defect))
      },
    },
    listDeleted: {
      needs: 'resident',
      run: async (actor) => db.defects.filter((d) => canRestore(asActor(actor), d)).map((d) => toView(actor, d)),
    },
    restoreDefect: {
      needs: 'resident',
      run: async (actor, id) => {
        const defect = db.defects.find((d) => d.id === id)
        if (!defect || !canRestore(asActor(actor), defect)) throw notFound()
        defect.deletedOn = null
        log(actor, '글 되살리기', nameOf(defect))
      },
    },
    setDefectStatus: {
      needs: 'resident',
      run: async (actor, id, status, donePhotoId) => {
        const defect = readable(actor, id)
        if (!canSetStatus(asActor(actor), defect)) throw notFound()
        if (!['open', 'doing', 'done'].includes(status)) throw new ApiError('invalid', '처리 상태가 올바르지 않습니다.')
        if (donePhotoId !== undefined) {
          if (defect.photos.some((photo) => photo.id === donePhotoId)) throw new ApiError('invalid', '이미 붙어 있는 사진입니다.')
          const photos = [...defect.photos, { id: donePhotoId, kind: 'done' as const, mark: null }]
          if (photos.length > MAX_PHOTOS) throw new ApiError('invalid', `사진은 ${MAX_PHOTOS}장까지 올릴 수 있습니다.`)
          attachPhotos(actor, id, photos)
          defect.photos = photos
        }
        defect.status = status
        defect.doneOn = status === 'done' ? todayInSeoul() : null
        defect.updatedOn = todayInSeoul()
        // 세대 하자의 상태는 그 집 일이라 관리자의 변경 기록에는 올리지 않는다.
        if (defect.scope === 'common') log(actor, `처리 상태: ${statusLabel[status]}`, nameOf(defect))
      },
    },
    uploadPhoto: {
      needs: 'resident',
      run: async (actor, file, isWaiting) => {
        await assertJpeg(file)
        if (isWaiting === true && waitingPhotos(actor).length >= MAX_WAITING_PHOTOS) {
          throw new ApiError('conflict', `미리 올려 두는 사진은 ${MAX_WAITING_PHOTOS}장까지입니다. 먼저 하자를 등록해 주세요.`)
        }
        const id = newId()
        db.photos.push({ id, ownerUid: actor.uid, defectId: null, isWaiting: isWaiting === true, url: URL.createObjectURL(file) })
        return id
      },
    },
    listWaitingPhotos: { needs: 'resident', run: async (actor) => waitingPhotos(actor).map((photo) => photo.id) },
    dropWaitingPhotos: {
      needs: 'resident',
      run: async (actor, ids) => {
        if (!Array.isArray(ids)) throw new ApiError('invalid', '사진이 올바르지 않습니다.')
        for (const photo of waitingPhotos(actor)) if (ids.includes(photo.id)) photo.isWaiting = false
      },
    },
    photoUrl: {
      needs: 'resident',
      run: async (actor, id) => {
        const photo = db.photos.find((p) => p.id === id)
        const defect = db.defects.find((d) => d.id === photo?.defectId)
        const isAllowed = photo && (defect ? canRead(asActor(actor), defect) && defect.photos.some((p) => p.id === id) : photo.ownerUid === actor.uid)
        if (!isAllowed) throw new ApiError('not_found', '없는 사진입니다.')
        return photo.url
      },
    },

    adminSummary: {
      needs: 'admin',
      run: async () => ({
        waitingMembers: db.members.filter((m) => m.emailVerified && m.unitRequest && (m.approval === 'pending' || m.approval === 'approved')).length,
        waitingCommon: db.defects.filter((d) => d.review === 'pending' && d.deletedOn === null).length,
        common: countByStatus(liveDefects('common')),
        uncheckedUnits: db.units.filter((unit) => !unit.isOrientationChecked).length,
      }),
    },
    adminStats: {
      needs: 'superAdmin',
      run: async () => {
        const defects = liveDefects('unit')
        const units = db.units.flatMap((unit): UnitStat[] => {
          const rows = defects.filter((d) => d.unitId === unit.id)
          if (rows.length === 0) return []
          return [{ unit, counts: countByStatus(rows), lastCreatedOn: rows.map((d) => d.createdOn).sort().at(-1)! }]
        })
        return { unitCount: db.units.length, unit: countByStatus(defects), units, photoBytes: db.photos.length * 550_000, openByTrade: countOpenByTrade() }
      },
    },
    adminMembers: { needs: 'admin', run: async (actor) => memberRows(actor) },
    adminMemberPage: {
      needs: 'admin',
      run: async (actor, { isWaiting, state, words }, page) => {
        const isMatch = matchWords(words)
        const all = memberRows(actor)
        const waiting = all.filter((m) => m.unitRequest && (m.approval === 'pending' || m.approval === 'approved'))
        const found = (isWaiting ? waiting : all).filter((m) => (!state || m.role === state || m.approval === state) && isMatch(m.name, contactOf(m), m.unit && unitName(m.unit)))
        return { ...pageOf(found, page), waiting: waiting.length, all: all.length }
      },
    },
    adminApproveMember: {
      needs: 'admin',
      run: async (actor, memberUid, seen) => {
        const member = findMember(memberUid)
        assertCanDecide(actor, member)
        const request = member.unitRequest
        if (!member.emailVerified || !request || member.approval === 'suspended') throw new ApiError('conflict', '승인할 신청이 없습니다.')
        if ((['dong', 'ho', 'planType', 'mirrored'] as const).some((key) => request[key] !== seen?.[key])) throw new ApiError('conflict', '검토하는 사이 신청 내용이 바뀌었습니다. 새 내용을 다시 확인해 주세요.')
        const unit = findUnit(request)
        if (!unit) throw new ApiError('conflict', '단지에 없는 동·호수입니다.')
        const existing = sameQuick(member)
        if (existing) {
          if (member.approval === 'approved') throw new ApiError('conflict', '그 호수에 같은 닉네임의 회원이 이미 있습니다.')
          if (existing.approval === 'suspended') throw new ApiError('conflict', '정지된 회원이 다시 낸 신청입니다. 정지를 먼저 해제해 주세요.')
          db.members.splice(db.members.indexOf(member), 1)
          log(actor, '간편번호 다시 정하기 승인', existing)
          return
        }
        // 신청한 사람이 고른 값으로 이미 확인된 평면을 바꾸지 않는다. 비어 있는 값만 채운다.
        unit.planType ??= request.planType
        if (!unit.isOrientationChecked && request.mirrored !== null) Object.assign(unit, { mirrored: request.mirrored, isOrientationChecked: true })
        Object.assign(member, { approval: 'approved', unitId: unit.id, unitRequest: null, reason: '' })
        log(actor, '가입 승인', member)
      },
    },
    adminRejectMember: {
      needs: 'admin',
      run: async (actor, memberUid, rawReason) => {
        const member = findMember(memberUid)
        assertCanDecide(actor, member)
        const reason = requireReason(rawReason)
        // 정지된 회원을 반려로 바꾸면 다시 신청할 수 있게 되어 정지가 풀린 것과 같다.
        if (!member.unitRequest || member.approval === 'suspended') throw new ApiError('conflict', '반려할 신청이 없습니다.')
        log(actor, '신청 반려', member, reason)
        // 이미 승인된 회원의 호수 변경 신청이면 기존 권한은 그대로 둔다.
        if (member.approval === 'approved') member.unitRequest = null
        else member.approval = 'rejected'
        member.reason = reason
      },
    },
    adminSuspendMember: {
      needs: 'admin',
      run: async (actor, memberUid, rawReason) => {
        const member = findMember(memberUid)
        assertCanManage(actor, member)
        const reason = requireReason(rawReason)
        if (member.approval !== 'approved') throw new ApiError('conflict', '승인된 회원만 정지할 수 있습니다.')
        assertNotLastSuperAdmin(member)
        Object.assign(member, { approval: 'suspended', reason })
        log(actor, '일시 정지', member, reason)
      },
    },
    adminRestoreMember: {
      needs: 'admin',
      run: async (actor, memberUid) => {
        const member = findMember(memberUid)
        assertCanManage(actor, member)
        if (member.approval !== 'suspended') throw new ApiError('conflict', '정지된 회원이 아닙니다.')
        Object.assign(member, { approval: 'approved', reason: '' })
        log(actor, '정지 해제', member)
      },
    },
    adminMoveOutMember: {
      needs: 'admin',
      run: async (actor, memberUid, rawReason) => {
        const member = findMember(memberUid)
        assertCanManage(actor, member)
        const reason = requireReason(rawReason)
        assertNotLastSuperAdmin(member)
        if (!member.unitId) throw new ApiError('conflict', '연결된 호수가 없습니다.')
        log(actor, '이사 처리', member, reason)
        // 관리자 역할을 남겨 두면 나중에 입주민으로 다시 승인할 때 관리자 권한까지 돌아온다.
        Object.assign(member, { approval: 'rejected', role: 'resident', unitId: null, unitRequest: null, reason })
      },
    },
    adminSetRole: {
      needs: 'superAdmin',
      run: async (actor, memberUid, role, rawReason) => {
        const member = findMember(memberUid)
        const reason = requireReason(rawReason)
        if (!Object.hasOwn(roleLabel, role)) throw new ApiError('invalid', '역할이 올바르지 않습니다.')
        if (member.approval !== 'approved') throw new ApiError('conflict', '승인된 회원의 역할만 바꿀 수 있습니다.')
        if (member.quickCode && role !== 'resident') throw new ApiError('conflict', '빠른 가입 회원은 관리자로 지정할 수 없습니다. 이메일로 가입한 계정을 지정해 주세요.')
        if (member.role === role) throw new ApiError('conflict', `이미 ${roleLabel[role]}입니다.`)
        assertNotLastSuperAdmin(member)
        log(actor, `역할 변경: ${roleLabel[member.role]} → ${roleLabel[role]}`, member, reason)
        member.role = role
      },
    },
    adminErasePreview: { needs: 'superAdmin', run: async (_actor, memberUid) => planErase(memberUid).preview },
    adminEraseMember: {
      needs: 'superAdmin',
      run: async (actor, memberUid, typedName, seen, keepShared) => {
        const { member, own, shared, preview, isAlone } = planErase(memberUid)
        const plain = (name: unknown) => String(name).replace(/\s/g, '')
        if (plain(typedName) !== plain(member.name)) throw new ApiError('invalid', '적은 이름이 회원의 이름과 다릅니다.')
        if ((Object.keys(preview) as (keyof ErasePreview)[]).some((key) => String(preview[key]) !== String(seen?.[key]))) throw new ApiError('conflict', '확인하는 사이 글이나 사진이 바뀌었습니다. 다시 확인해 주세요.')
        if (shared.posts.length + shared.photos.length > 0 && typeof keepShared !== 'boolean') throw new ApiError('invalid', '함께 쓰는 글과 사진을 지울지 골라 주세요.')
        const posts = new Set([...own.posts, ...(keepShared ? [] : shared.posts)])
        const photos = new Set([...own.photos, ...(keepShared ? [] : shared.photos)])
        const photoIds = new Set([...photos].map((photo) => photo.id))
        db.defects = db.defects.filter((d) => !posts.has(d))
        db.photos = db.photos.filter((photo) => !photos.has(photo))
        for (const defect of db.defects) {
          defect.photos = defect.photos.filter(({ id }) => !photoIds.has(id))
          if (defect.authorUid === member.uid) defect.authorUid = null
          if (isAlone) defect.sameUnitIds = defect.sameUnitIds.filter((unitId) => unitId !== member.unitId)
        }
        for (const photo of db.photos) if (photo.ownerUid === member.uid) photo.ownerUid = null
        for (const entry of db.logs) if (entry.targetUid === member.uid) Object.assign(entry, { target: '삭제된 회원', targetUid: null, reason: '' })
        db.members.splice(db.members.indexOf(member), 1)
        log(actor, '회원 완전 삭제', '삭제된 회원', `글 ${posts.size}건, 사진 ${photos.size}장`)
      },
    },
    // 초안에는 따로 지울 저장소가 없다.
    adminErasedPhotos: { needs: 'superAdmin', run: async () => [] },
    adminSweepPhotos: { needs: 'superAdmin', run: async () => {} },
    adminDefects: { needs: 'superAdmin', run: async (actor) => list(actor, (d) => d.scope === 'unit') },
    adminCommon: { needs: 'admin', run: async (actor) => list(actor, (d) => d.scope !== 'unit') },
    adminDefectPage: {
      needs: 'superAdmin',
      run: async (actor, { status, dong, trade, words }, page) => {
        const isMatch = matchWords(words)
        const found = list(actor, (d) => d.scope === 'unit').filter(
          (d) => (!status || d.status === status) && (dong === undefined || d.unit?.dong === dong) && (trade === undefined || d.trade === trade) && isMatch(d.unit && unitName(d.unit), defectTitle(d), d.part, d.symptom, d.note),
        )
        return pageOf(found, page)
      },
    },
    adminCommonPage: {
      needs: 'admin',
      run: async (actor, { isWaiting, status, scope, words }, page) => {
        const isMatch = matchWords(words)
        const all = list(actor, (d) => d.scope !== 'unit')
        const waiting = all.filter((d) => d.review === 'pending').reverse()
        const found = (isWaiting ? waiting : all).filter(
          (d) => (!status || (d.scope === 'common' && d.review === 'approved' && d.status === status)) && (!scope || d.scope === scope) && isMatch(defectTitle(d), d.part, d.symptom, d.placeDetail, d.note),
        )
        return { ...pageOf(found, page), waiting: waiting.length, all: all.length }
      },
    },
    adminReviewCommon: {
      needs: 'admin',
      run: async (actor, id, version, isApproved, rawReason) => {
        const defect = readable(actor, id)
        if (defect.scope === 'unit') throw notFound()
        if (defect.version !== version) throw new ApiError('conflict', '검토하는 사이 글이 바뀌었습니다. 새 내용을 다시 확인해 주세요.')
        const reason = isApproved ? '' : requireReason(rawReason)
        const wasPublic = defect.review === 'approved'
        Object.assign(defect, { review: isApproved ? 'approved' : 'rejected', reviewReason: reason })
        log(actor, isApproved ? '공용부 글 승인' : wasPublic ? '공용부 글 공개 취소' : '공용부 글 반려', nameOf(defect), reason)
      },
    },
    adminUnits: { needs: 'admin', run: async () => sortedUnits() },
    adminDongs: { needs: 'admin', run: async () => [...new Set(sortedUnits().map((unit) => unit.dong))] },
    adminUnitPage: {
      needs: 'admin',
      run: async (_actor, { dong, ho, isUncheckedOnly }, page) => {
        const isMatch = matchWords(ho)
        const found = sortedUnits().filter((unit) => (dong === undefined || unit.dong === dong) && !(isUncheckedOnly && unit.isOrientationChecked) && isMatch(String(unit.ho)))
        const { rows, ...rest } = pageOf(found, page)
        const peopleOf = (unitId: string) => db.members.filter((m) => m.emailVerified && m.unitId === unitId && m.approval === 'approved').map((m) => `${m.name} (${m.relation})`)
        return { ...rest, rows: rows.map((unit) => ({ ...unit, people: peopleOf(unit.id) })) }
      },
    },
    adminSetUnitPlan: {
      needs: 'admin',
      run: async (actor, unitId, planType, mirrored, isWholeLine) => {
        const unit = unitOf(unitId)
        if (!unit || !PLAN_TYPES.includes(planType)) throw new ApiError('invalid', '호수나 평면 타입이 올바르지 않습니다.')
        const isLine = isWholeLine === true
        const targets = isLine ? db.units.filter((u) => u.dong === unit.dong && lineOf(u) === lineOf(unit)) : [unit]
        for (const target of targets) Object.assign(target, { planType, mirrored: mirrored === true, isOrientationChecked: true })
        log(actor, '평면 타입 변경', `${isLine ? `${unit.dong}동 ${lineOf(unit)}호 라인 ${targets.length}세대` : unitName(unit)} ${planType}${mirrored ? ' 반전' : ''}`)
      },
    },
    adminFloorplans: { needs: 'superAdmin', run: async () => PLAN_TYPES.map((type) => ({ type, plan: planOf(type) })) },
    adminSetFloorplan: {
      needs: 'superAdmin',
      run: async (actor, type, image, mirroredImage) => {
        if (!PLAN_TYPES.includes(type)) throw new ApiError('invalid', '평면 타입이 올바르지 않습니다.')
        const current = planOf(type)
        const { width, height } = await parsePlanImages(image, mirroredImage, current)
        const base: Floorplan = current ?? { type, width, height, view: [0, 0, width, height], rooms: [], image: null, mirroredImage: null }
        db.floorplans[type] = { ...base, image: URL.createObjectURL(image), mirroredImage: URL.createObjectURL(mirroredImage) }
        log(actor, current ? '도면 교체' : '도면 등록', type)
      },
    },
    adminLogs: { needs: 'superAdmin', run: async () => [...db.logs] },
    adminLogPage: {
      needs: 'superAdmin',
      run: async (_actor, { action, words, targetUid }, page) => {
        const isMatch = matchWords(words)
        const found = db.logs.filter((log) => (!action || log.action === action) && (!targetUid || log.targetUid === targetUid) && isMatch(log.actor, log.target, log.reason))
        return { ...pageOf(found, page), actions: [...new Set(db.logs.map((log) => log.action))].sort() }
      },
    },
  }

  // 모든 호출이 이 한 곳을 지난다. 회원 상태는 매번 새로 읽어 정지와 이사가 바로 반영된다.
  const call = async (name: keyof Api, args: unknown[]) => {
    const { needs, run } = endpoints[name]
    const actor = db.members.find((m) => m.uid === uid) ?? null
    if (needs !== 'public' && !actor) throw new ApiError('unauthenticated', '로그인이 필요합니다.')
    if (needs !== 'public' && !meetsLevel(actor, needs)) throw new ApiError('forbidden', '권한이 없습니다.')
    const result = await (run as (actor: Member | null, ...rest: unknown[]) => Promise<unknown>)(actor, ...args)
    onChange()
    return structuredClone(result)
  }
  const names = Object.keys(endpoints) as (keyof Api)[]
  return Object.fromEntries(names.map((name) => [name, (...args: unknown[]) => call(name, args)])) as Api
}
