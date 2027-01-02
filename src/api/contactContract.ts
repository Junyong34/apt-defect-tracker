import { beforeEach, describe, expect, it } from 'vitest'
import type { ContactInput } from '../domain/contacts'
import { code, describeRules, type MemberWorld, type Rule } from './memberContract'
import type { Api } from './types'

export const contactInput = (extra: Partial<ContactInput> = {}): ContactInput => ({
  category: 'AS 콜센터', name: '정수기', phone: '1588-0000', company: '', handles: '', place: '', hours: '', email: '', aliases: '', isMain: false, ...extra,
})
const firstId = async ({ as }: MemberWorld) => (await as('admin').listContacts())[0].id

/** 연락처 기능마다 필요한 권한 */
export const contactRules = {
  listContacts: { needs: 'resident', call: (api) => api.listContacts() },
  adminCreateContact: { needs: 'admin', call: (api) => api.adminCreateContact(contactInput()) },
  adminUpdateContact: { needs: 'admin', call: async (api, world) => api.adminUpdateContact(await firstId(world), contactInput()) },
  adminDeleteContact: { needs: 'admin', call: async (api, world) => api.adminDeleteContact(await firstId(world)) },
} satisfies Partial<Record<keyof Api, Rule<MemberWorld>>>

/** 연락처에 대한 약속. 초안용 가짜 서버와 실제 Supabase(supabase/tests)에 똑같이 돌린다. */
export function describeContactContract(name: string, createWorld: () => MemberWorld | Promise<MemberWorld>) {
  describe(`${name}: 연락처 약속`, () => {
    describeRules(contactRules, createWorld, ({ as }) => Promise.all([as('admin').listContacts(), as('superAdmin').adminLogs()]))

    let world: MemberWorld
    let admin: Api
    beforeEach(async () => {
      world = await createWorld()
      admin = world.as('admin')
    })
    const lastLog = async () => (await world.as('superAdmin').adminLogs())[0]

    it('추가한 연락처는 맨 뒤에, 적은 그대로(앞뒤 빈칸만 빼고) 모든 입주민에게 보인다', async () => {
      const input = contactInput({ company: '가나다', handles: '누수', place: '1층', hours: '평일', email: 'help@example.com', aliases: '물' })
      const id = await admin.adminCreateContact({ ...input, name: '  정수기 ' })
      expect((await world.as('otherType').listContacts()).at(-1)).toEqual({ ...input, id })
      expect(await lastLog()).toMatchObject({ action: '연락처 추가', target: '정수기 1588-0000' })
    })
    it('고치면 순서는 그대로이고, 바뀌기 전 번호가 기록에 남는다', async () => {
      const before = await admin.listContacts()
      await admin.adminUpdateContact(before[1].id, { ...contactInput(), phone: '02-123-4567' })
      const after = await admin.listContacts()
      expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id))
      expect(after[1]).toMatchObject({ name: '정수기', phone: '02-123-4567' })
      expect(await lastLog()).toMatchObject({ action: '연락처 수정', reason: `이전 번호 ${before[1].phone}` })
    })
    it('지우면 목록에서 빠지고, 지운 연락처는 다시 고치거나 지울 수 없다', async () => {
      const [first, ...rest] = await admin.listContacts()
      await admin.adminDeleteContact(first.id)
      expect(await admin.listContacts()).toEqual(rest)
      for (const id of [first.id, crypto.randomUUID()]) {
        await expect(admin.adminDeleteContact(id)).rejects.toEqual(code('not_found'))
        await expect(admin.adminUpdateContact(id, contactInput())).rejects.toEqual(code('not_found'))
      }
    })
    it('잘못된 값은 거절하고 아무것도 바꾸지 않는다', async () => {
      const before = await admin.listContacts()
      const bad: object[] = [
        { name: ' ' }, { name: '가'.repeat(41) }, { name: null }, { category: '없는 분류' }, { category: null },
        { phone: '' }, { phone: 'javascript:alert(1)' }, { phone: '1588-0000;ext=1' }, { phone: '1'.repeat(21) },
        { email: 'a@b?bcc=c@d' }, { email: '주소 아님' }, { aliases: '가'.repeat(101) }, { hours: 9 },
      ]
      for (const extra of bad) {
        const input = { ...contactInput(), ...extra } as ContactInput
        await expect(admin.adminCreateContact(input), JSON.stringify(extra)).rejects.toEqual(code('invalid'))
        await expect(admin.adminUpdateContact(before[0].id, input), JSON.stringify(extra)).rejects.toEqual(code('invalid'))
      }
      await expect(admin.adminCreateContact(null as unknown as ContactInput)).rejects.toEqual(code('invalid'))
      expect(await admin.listContacts()).toEqual(before)
    })
    it('홈에는 네 곳까지만 두고, 이미 홈에 있는 것은 그대로 고칠 수 있다', async () => {
      const mains = async () => (await admin.listContacts()).filter((c) => c.isMain)
      while ((await mains()).length < 4) await admin.adminCreateContact(contactInput({ isMain: true }))
      await expect(admin.adminCreateContact(contactInput({ isMain: true }))).rejects.toEqual(code('conflict'))
      const [main] = await mains()
      await admin.adminUpdateContact(main.id, contactInput({ isMain: true }))
      await admin.adminUpdateContact(main.id, contactInput())
      await expect(admin.adminCreateContact(contactInput({ isMain: true }))).resolves.toBeTruthy()
    })
  })
}
