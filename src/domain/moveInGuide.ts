import { squash } from './contacts'

/** 입주안내문의 한 항목 */
export type GuideSection = {
  no: number
  chapter: string
  title: string
  /** 안내문에 찍힌 쪽 번호. 안내문에 없고 우리가 덧붙인 글이면 비어 있다. */
  pages: string
  /** 줄마다 '## 소제목', '이름 | 값', 또는 문장 */
  body: string
  /** 화면에는 나오지 않지만 이 말로도 찾힌다. */
  aliases: string
}
export type GuideLine = { kind: 'heading'; text: string } | { kind: 'text'; text: string } | { kind: 'row'; label: string; text: string }

export function readGuideBody(body: string): GuideLine[] {
  return body.split('\n').filter((line) => line.trim()).map((line) => {
    if (line.startsWith('## ')) return { kind: 'heading', text: line.slice(3) }
    const at = line.indexOf(' | ')
    return at < 0 ? { kind: 'text', text: line } : { kind: 'row', label: line.slice(0, at), text: line.slice(at + 3) }
  })
}

const lineText = (line: GuideLine) => (line.kind === 'row' ? `${line.label} ${line.text}` : line.text)

export type GuideHit = { section: GuideSection; /** 찾은 말이 들어 있는 줄. 많이 들어 있는 줄부터 세 줄까지 */ lines: GuideLine[] }
export type GuideResult = { hits: GuideHit[]; /** 모든 말이 든 항목이 없어 일부만 맞는 항목을 골랐다. */ isPartial: boolean }

const MAX_LINES = 3

/** 띄어 쓴 말이 모두 든 항목을 찾고, 없으면 가장 많이 든 항목을 고른다. 제목에 든 항목이 먼저다. */
export function searchGuide(sections: GuideSection[], query: string): GuideResult {
  const words = [...new Set(query.split(/\s+/).map(squash).filter(Boolean))]
  if (words.length === 0) return { hits: [], isPartial: false }
  const count = (text: string) => words.filter((word) => text.includes(word)).length

  const scored = sections.map((section) => {
    const lines = readGuideBody(section.body).map((line) => ({ line, text: squash(lineText(line)) }))
    const title = squash(section.title)
    const aliases = section.aliases.split(/\s+/).map(squash).join('|')
    // 칸 경계를 남겨, 앞 줄의 끝과 뒤 줄의 처음이 이어진 말로 찾히지 않게 한다.
    const found = count([squash(section.chapter), title, aliases, ...lines.map(({ text }) => text)].join('|'))
    return { section, lines, found, rank: count(title) * 2 + count(aliases) }
  })
  const best = Math.max(0, ...scored.map(({ found }) => found))
  if (best === 0) return { hits: [], isPartial: false }
  const hits = scored
    .filter(({ found }) => found === best)
    .toSorted((a, b) => b.rank - a.rank)
    .map(({ section, lines }) => ({
      section,
      lines: lines
        .map(({ line, text }) => ({ line, found: line.kind === 'heading' ? 0 : count(text) }))
        .filter(({ found }) => found > 0)
        .toSorted((a, b) => b.found - a.found)
        .slice(0, MAX_LINES)
        .map(({ line }) => line),
    }))
  return { hits, isPartial: best < words.length }
}

/** 안내문에 나온 순서대로 묶는다. */
export const groupGuide = (sections: GuideSection[]) =>
  [...new Set(sections.map(({ chapter }) => chapter))].map((chapter) => ({ chapter, sections: sections.filter((s) => s.chapter === chapter) }))

/** 글 속의 전화번호를 나눈다. 홀수 번째가 번호다. */
export const splitPhones = (text: string) => text.split(/(?<![\d-])(0\d{1,3}-\d{3,4}-\d{4}|1\d{3}-\d{4})(?![\d-])/)
