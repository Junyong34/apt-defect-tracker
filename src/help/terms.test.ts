import { expect, test } from 'vitest'
import { TRADES } from '../domain/types'
import { tradeTerms } from './terms'

test('고를 수 있는 공종과 설명이 있는 공종이 같다', () => {
  expect(Object.keys(tradeTerms).toSorted()).toEqual([...new Set(Object.values(TRADES).flat())].toSorted())
})
