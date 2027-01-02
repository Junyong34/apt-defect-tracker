import { expect, it } from 'vitest'
import { createDemoDb } from '../demo/fixtures'
import { groupContacts, searchContacts } from './contacts'

const contacts = createDemoDb().contacts
const find = (query: string) => searchContacts(contacts, query).map(({ name, company }) => company || name)

it.each([
  ['소음', ['알텍이시스']],
  ['화면램프', ['하츠']],
  ['후드', ['하츠', '알텍이시스']],
  ['후드 소음', ['알텍이시스']],
  ['인터폰', ['㈜코맥스']],
  ['(주)코맥스', ['㈜코맥스']],
  ['16440806', ['하츠']],
  ['032-555', ['관리사무소']],
  ['후드·빨래건조대', ['하츠']],
  ['관리비관리실', []],
  ['없는말', []],
])('%s(으)로 찾는다', (query, names) => expect(find(query)).toEqual(names))

it('검색어가 비었거나 기호뿐이면 모두 보여준다', () => {
  for (const query of ['', '  ', '-']) expect(searchContacts(contacts, query)).toEqual(contacts)
})

it('분류 순서대로 묶고 빈 분류는 뺀다', () => {
  expect(groupContacts(contacts).map(({ category }) => category)).toEqual(['단지 생활', 'AS 콜센터', '공공기관'])
  expect(groupContacts([])).toEqual([])
})
