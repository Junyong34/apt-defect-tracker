export const CONTACT_CATEGORIES = ['단지 생활', 'AS 콜센터', '공공기관', '기타'] as const
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number]

export type ContactInput = {
  category: ContactCategory
  name: string
  phone: string
  /** 맡은 회사 */
  company: string
  /** 맡는 일이나 증상 */
  handles: string
  place: string
  hours: string
  email: string
  /** 화면에는 나오지 않지만 이 말로도 찾힌다. */
  aliases: string
  /** 홈에 바로 보여줄지 */
  isMain: boolean
}
export type Contact = ContactInput & { id: string }

/** 띄어쓰기, 가운뎃점, 하이픈을 다르게 적어도 같은 말로 본다. */
export const squash = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** 띄어 쓴 말이 모두 들어 있는 연락처만 남긴다. */
export function searchContacts(contacts: Contact[], query: string): Contact[] {
  const words = query.split(/\s+/).map(squash).filter(Boolean)
  return contacts.filter((c) => {
    // 칸 경계를 남겨, 앞 칸의 끝과 뒤 칸의 처음이 이어진 말로 찾히지 않게 한다.
    const text = [c.category, c.name, c.phone, c.company, c.handles, c.place, c.email, ...c.aliases.split(/\s+/)].map(squash).join('|')
    return words.every((word) => text.includes(word))
  })
}

/** 분류 순서대로 묶는다. 비어 있는 분류는 뺀다. */
export const groupContacts = (contacts: Contact[]) =>
  CONTACT_CATEGORIES.map((category) => ({ category, contacts: contacts.filter((c) => c.category === category) })).filter((group) => group.contacts.length > 0)
