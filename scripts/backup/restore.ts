// 백업 파일을 빈 Supabase 프로젝트에 되돌린다: npm run backup:restore -- <파일>
import { spawnSync } from 'node:child_process'
import { restore } from './database.ts'
import { ask, connect, parseTarget } from './mac.ts'

const [file] = process.argv.slice(2)
try {
  if (!file) throw new Error('사용법: npm run backup:restore -- <백업 파일>')
  console.log('supabase db push를 마친 빈 프로젝트의 Session pooler 주소를 넣으세요. 내용이 있는 프로젝트는 덮어쓰지 않습니다.')
  const target = parseTarget(await ask('주소: '))
  console.log('DB 비밀번호(화면에 보이지 않습니다): ')
  const typed = spawnSync('/bin/sh', ['-c', 'trap "stty echo" EXIT INT TERM; stty -echo; IFS= read -r password; printf %s "$password"'], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' })
  const sql = connect(target, typed.stdout)
  try {
    console.table(await restore(sql, file))
  } finally {
    await sql.end({ timeout: 5 })
  }
  console.log('복구를 마쳤습니다. 표의 숫자는 되돌린 줄 수입니다.')
} catch (error) {
  console.error(`복구하지 못했습니다. DB는 바뀌지 않았습니다. ${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
}
