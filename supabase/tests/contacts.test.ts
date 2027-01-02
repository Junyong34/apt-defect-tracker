import { afterAll, expect, it } from 'vitest'
import { describeContactContract } from '../../src/api/contactContract'
import { closeAll, createWorld, sql } from './local'

describeContactContract('실제 Supabase', createWorld)
afterAll(closeAll)

it('지운 연락처는 행이 그대로 남고, 섞어 보낸 id와 지운 때는 버려진다', async () => {
  const world = await createWorld()
  const [first] = await world.as('admin').listContacts()
  await world.as('admin').adminDeleteContact(first.id)
  const [row] = await sql`select name, deleted_at from private.contacts where id = ${first.id}`
  expect(row).toMatchObject({ name: first.name, deleted_at: expect.any(Date) })

  const { id: _id, ...input } = first
  const { data } = await world.client('admin').rpc('admin_create_contact', { input: { ...input, id: first.id, no: 1, deleted_at: '2020-01-01' } })
  expect(data).not.toBe(first.id)
  expect((await world.as('residentA').listContacts()).at(-1)).toEqual({ ...input, id: data })
})
