// 백업 파일의 개수와 용량을 보여 주고(npm run backup:report), 기간을 정해 지운다(npm run backup:clean -- <일수>).
import { existsSync, readdirSync, rmSync, statfsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ask, BACKUP_DIR, CONFIG, readConfig } from './mac.ts'
import { dayOf, expired, interval, isOverdue, KEEP_DAYS, KEEP_LATEST, listBackups, parseDays } from './schedule.ts'

const now = new Date()
/** Finder와 같이 1,000 단위로 센다. */
function size(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let step = 0
  for (; bytes >= 1000 && step < units.length - 1; step++) bytes /= 1000
  return `${step > 0 && bytes < 100 ? bytes.toFixed(1) : Math.round(bytes)} ${units[step]}`
}
const sizeOf = (name: string) => statSync(join(BACKUP_DIR, name)).size
const total = (names: string[]) => names.reduce((sum, name) => sum + sizeOf(name), 0)
const list = (names: string[]) => names.forEach((name) => console.log(`  ${name}  ${size(sizeOf(name)).padStart(8)}`))

function report(names: string[]) {
  const backups = listBackups(names)
  const files = backups.map(({ name }) => name)
  console.log(`백업 폴더: ${BACKUP_DIR}`)
  console.log(`백업 파일: ${files.length}개, 모두 ${size(total(files))}`)
  const disk = statfsSync(homedir())
  console.log(`디스크 남은 공간: ${size(disk.bavail * disk.bsize)} / ${size(disk.blocks * disk.bsize)}`)
  if (backups.length > 0) {
    console.log(`기간: ${dayOf(backups.at(-1)!.at)} ~ ${dayOf(backups[0].at)}\n`)
    list(files)
  }
  console.log()
  if (!existsSync(CONFIG)) {
    console.log('자동 백업이 켜져 있지 않습니다. npm run backup:setup을 실행해 주세요.')
    return
  }
  const startedOn = new Date(readConfig().startedOn)
  if (isOverdue(names, startedOn, now)) console.log('예정일을 이틀 넘게 백업하지 못했습니다. npm run backup을 실행해 이유를 확인하세요.')
  console.log(`자동 백업: ${interval(startedOn, now) === 1 ? '매일' : '7일마다'}. ${KEEP_DAYS}일이 지난 파일은 저절로 지우고 최근 ${KEEP_LATEST}개는 늘 남깁니다.`)
}

async function clean(names: string[], typed: string | undefined) {
  const days = parseDays(typed ?? (await ask('며칠이 지난 백업을 지울까요? (예: 14): ')))
  const old = expired(names, now, days)
  if (old.length === 0) {
    console.log(`지울 파일이 없습니다. 최근 ${KEEP_LATEST}개는 ${days}일이 지났어도 지우지 않습니다.`)
    return
  }
  console.log(`${days}일이 지난 백업 ${old.length}개, 모두 ${size(total(old))}`)
  list(old)
  console.log(`남는 백업: ${listBackups(names).length - old.length}개. 지운 파일은 휴지통에 남지 않습니다.`)
  if ((await ask('지우려면 "삭제"를 입력하세요: ')).normalize('NFC') !== '삭제') {
    console.log('지우지 않았습니다.')
    return
  }
  for (const name of old) rmSync(join(BACKUP_DIR, name))
  console.log(`${old.length}개를 지웠습니다.`)
}

try {
  const names = existsSync(BACKUP_DIR) ? readdirSync(BACKUP_DIR) : []
  const [command, days] = process.argv.slice(2)
  if (command === 'clean') await clean(names, days)
  else report(names)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
