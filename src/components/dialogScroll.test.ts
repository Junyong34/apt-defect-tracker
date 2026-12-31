import { expect, test } from 'vitest'

const sources = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx'], { eager: true, query: '?raw', import: 'default' })

/** 창 안의 Layout에 height="auto"를 주면 긴 내용이 창 밖으로 넘치고 스크롤 없이 잘린다. 시험 환경은 화면 배치를 계산하지 못해 코드로 확인한다. */
test('창 안의 내용은 스크롤된다', () => {
  const dialogs = Object.entries(sources).filter(([, code]) => code.includes('<Dialog '))
  expect(dialogs.length).toBeGreaterThan(0)
  const broken = dialogs.filter(([, code]) => /<Layout\s[^>]*?height="auto"/.test(code)).map(([file]) => file)
  expect(broken).toEqual([])
})
