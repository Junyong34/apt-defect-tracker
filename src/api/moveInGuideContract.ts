import { describe, expect, it } from 'vitest'
import { describeRules, type MemberWorld, type Rule } from './memberContract'
import type { Api } from './types'

/** 입주안내문은 승인된 입주민만 읽는다. */
export const moveInGuideRules = {
  listMoveInGuide: { needs: 'resident', call: (api) => api.listMoveInGuide() },
} satisfies Partial<Record<keyof Api, Rule<MemberWorld>>>

/** 입주안내문에 대한 약속. 초안용 가짜 서버와 실제 Supabase(supabase/tests)에 똑같이 돌린다. */
export function describeMoveInGuideContract(name: string, createWorld: () => MemberWorld | Promise<MemberWorld>) {
  describe(`${name}: 입주안내문 약속`, () => {
    describeRules(moveInGuideRules, createWorld, ({ as }) => as('admin').listMoveInGuide())

    it('안내문에 나온 순서대로, 화면에 필요한 칸만 준다', async () => {
      const sections = await (await createWorld()).as('otherType').listMoveInGuide()
      expect(sections.length).toBeGreaterThan(1)
      expect(sections.map(({ no }) => no)).toEqual(sections.map(({ no }) => no).toSorted((a, b) => a - b))
      for (const section of sections) expect(Object.keys(section).toSorted()).toEqual(['aliases', 'body', 'chapter', 'no', 'pages', 'title'])
    })
  })
}
