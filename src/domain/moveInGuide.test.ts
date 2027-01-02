import { expect, it } from 'vitest'
import { createDemoDb } from '../demo/fixtures'
import { groupGuide, readGuideBody, searchGuide, splitPhones } from './moveInGuide'

const guide = createDemoDb().moveInGuide
const find = (query: string) => searchGuide(guide, query).hits.map(({ section }) => section.title)

it.each([
  ['사다리차', ['사다리차 이용', '이사 예약']],
  ['엘리베이터', ['이사 예약']],
  ['101동 사다리차', ['사다리차 이용']],
  ['02-000-1234', ['도시가스 연결']],
  ['0200-01234', ['도시가스 연결']],
  ['없는말', []],
  ['', []],
  [' - ', []],
])('%s(으)로 찾는다', (query, titles) => expect(find(query)).toEqual(titles))

it('모든 말이 든 항목이 없으면 가장 많이 맞는 항목을 고르고 그렇다고 알린다', () => {
  const result = searchGuide(guide, '도시가스 연결 없는말')
  expect(result.isPartial).toBe(true)
  expect(result.hits.map(({ section }) => section.title)).toEqual(['도시가스 연결'])
  expect(searchGuide(guide, '도시가스 연결').isPartial).toBe(false)
})

it('찾은 말이 든 줄을 많이 맞는 것부터 세 줄까지 보여준다', () => {
  const [hit] = searchGuide(guide, '102동 사다리차').hits
  expect(hit.lines[0]).toEqual({ kind: 'row', label: '102동', text: '1~3층은 사다리차를 쓸 수 없습니다.' })
  expect(hit.lines).toHaveLength(3)
})

it('줄을 소제목, 이름과 값, 문장으로 읽는다', () => {
  expect(readGuideBody('## 서류\n본인 | 신분증 | 도장\n\n그냥 글')).toEqual([
    { kind: 'heading', text: '서류' },
    { kind: 'row', label: '본인', text: '신분증 | 도장' },
    { kind: 'text', text: '그냥 글' },
  ])
})

it('안내문 순서대로 묶는다', () => expect(groupGuide(guide).map(({ chapter }) => chapter)).toEqual(['입주 준비', '이사와 공사']))

it.each([
  ['문의 02-000-1234 (내선 1)', ['02-000-1234']],
  ['1600-0000, 010-0000-0000', ['1600-0000', '010-0000-0000']],
  ['2026.12.28. ~ 2027.02.28.', []],
  ['계좌 1005-104-000000', []],
  ['번지 413-3', []],
])('%s에서 전화번호만 가른다', (text, phones) => {
  expect(splitPhones(text).filter((_, i) => i % 2 === 1)).toEqual(phones)
  expect(splitPhones(text).join('')).toBe(text)
})
