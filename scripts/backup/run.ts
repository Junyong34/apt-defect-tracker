// 백업을 한 번 만든다. 맥이 한 시간마다 `--scheduled`로 부르면 백업할 날에만 일한다.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dump, type Counts } from './database.ts'
import { APP_DIR, BACKUP_DIR, connect, notify, readConfig, readPassword } from './mac.ts'
import { dayOf, expired, fileName, isDue, isOverdue } from './schedule.ts'

const COUNTS = join(APP_DIR, 'counts.json')
const NOTIFIED = join(APP_DIR, 'notified-on')
const read = (file: string) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

const scheduled = process.argv.includes('--scheduled')
const now = new Date()
try {
  const config = readConfig()
  const startedOn = new Date(config.startedOn)
  mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 })
  const names = readdirSync(BACKUP_DIR)
  if (!scheduled || isDue(names, startedOn, now)) {
    try {
      const sql = connect(config, readPassword(config.user))
      const name = fileName(now)
      let counts: Counts
      try {
        counts = await dump(sql, join(BACKUP_DIR, name))
      } finally {
        await sql.end({ timeout: 5 })
      }
      const before: Counts = JSON.parse(read(COUNTS) || '{}')
      // 하자 글은 지울 수 없게 되어 있다. 줄었다면 DB가 비워졌거나 누가 직접 지운 것이다.
      const lost = (before['private.defects'] ?? 0) - (counts['private.defects'] ?? 0)
      if (lost > 0) notify(`하자 글이 지난 백업보다 ${lost}건 줄었습니다. 직접 지운 게 아니라면 35일 안에 확인하세요.`)
      writeFileSync(COUNTS, JSON.stringify(counts))
      for (const old of expired([...names, name], now)) rmSync(join(BACKUP_DIR, old))
      console.log(`${now.toLocaleString('ko-KR')} 백업 완료: ${join(BACKUP_DIR, name)} (회원 ${counts['private.members']}명, 하자 글 ${counts['private.defects']}건)`)
    } catch (error) {
      if (scheduled && isOverdue(names, startedOn, now) && read(NOTIFIED) !== dayOf(now)) {
        notify('며칠째 백업하지 못했습니다. 저장소 폴더에서 npm run backup을 실행해 이유를 확인하세요.')
        writeFileSync(NOTIFIED, dayOf(now))
      }
      throw error
    }
  }
} catch (error) {
  console.error(`${now.toLocaleString('ko-KR')} 백업 실패: ${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
}
