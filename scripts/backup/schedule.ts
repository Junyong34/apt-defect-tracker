// 언제 백업하고 무엇을 지울지 정한다. 날짜는 모두 이 컴퓨터의 시간이다.
const DAY = 86_400_000
/** 이보다 오래된 백업은 지운다. */
export const KEEP_DAYS = 35
/** 오래 백업하지 못했을 때 남은 것까지 지우지 않도록 최근 것은 늘 남긴다. */
export const KEEP_LATEST = 5
const PATTERN = /^haja-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})\.gz$/

const two = (value: number) => String(value).padStart(2, '0')
export const dayOf = (at: Date) => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`
export const fileName = (at: Date) => `haja-${dayOf(at)}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}.gz`

type Backup = { name: string; at: Date }
/** 백업 파일만 골라 최근 것부터 */
export function listBackups(names: string[]): Backup[] {
  return names.flatMap((name) => {
    const [, year, month, day, hour, minute, second] = PATTERN.exec(name)?.map(Number) ?? []
    return year ? [{ name, at: new Date(year, month - 1, day, hour, minute, second) }] : []
  }).sort((a, b) => b.at.getTime() - a.at.getTime())
}

const daysBetween = (from: Date, to: Date) =>
  Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / DAY)

/** 처음 3개월은 매일, 그다음부터는 7일에 한 번 */
export function interval(startedOn: Date, now: Date): 1 | 7 {
  return now < new Date(startedOn.getFullYear(), startedOn.getMonth() + 3, startedOn.getDate()) ? 1 : 7
}
export function isDue(names: string[], startedOn: Date, now: Date): boolean {
  const [latest] = listBackups(names)
  return !latest || daysBetween(latest.at, now) >= interval(startedOn, now)
}
/** 예정일을 이틀 넘기면 알린다. 하루 켜지 않은 정도로는 알리지 않는다. */
export function isOverdue(names: string[], startedOn: Date, now: Date): boolean {
  const last = listBackups(names)[0]?.at ?? startedOn
  return daysBetween(last, now) >= interval(startedOn, now) + 2
}
export function parseDays(typed: string): number {
  if (!/^[1-9]\d{0,3}$/.test(typed)) throw new Error('일수는 1 이상의 숫자로 적어 주세요. 예: npm run backup:clean -- 14')
  return Number(typed)
}
/** 지울 파일. 사람이 기간을 정해 지울 때도 최근 것은 남긴다. */
export function expired(names: string[], now: Date, keepDays = KEEP_DAYS): string[] {
  return listBackups(names).slice(KEEP_LATEST).filter(({ at }) => daysBetween(at, now) > keepDays).map(({ name }) => name)
}
