// 맥에 저장하는 것: 백업 파일, 설정(비밀번호 없음), 키체인의 DB 비밀번호.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { rootCertificates } from 'node:tls'
import postgres from 'postgres'

export type Target = { host: string; port: number; user: string; database: string }
export type Config = Target & { startedOn: string }

export const LABEL = 'apt-defect-backup'
/** iCloud가 가져가는 문서·데스크탑 폴더를 피한다. */
export const BACKUP_DIR = join(homedir(), 'apt-defect-backup')
export const APP_DIR = join(homedir(), 'Library', 'Application Support', LABEL)
export const CONFIG = join(APP_DIR, 'config.json')
export function readConfig(): Config {
  if (!existsSync(CONFIG)) throw new Error('아직 설정하지 않았습니다. npm run backup:setup을 먼저 실행해 주세요.')
  return JSON.parse(readFileSync(CONFIG, 'utf8'))
}

/** Supabase의 Connect 화면에서 복사한 주소. 비밀번호 자리는 읽지 않는다. */
export function parseTarget(url: string): Target {
  const match = /^postgres(?:ql)?:\/\/([a-z0-9._]+)(?::.*)?@([a-z0-9.-]+):(\d+)\/([a-z0-9_]+)(?:\?.*)?$/i.exec(url.trim())
  if (!match) throw new Error('주소를 알아볼 수 없습니다. postgresql:// 로 시작하는 줄 전체를 복사해 주세요.')
  const [, user, host, port, database] = match
  if (!/\.supabase\.(com|co)$/.test(host)) throw new Error('Supabase 주소가 아닙니다.')
  if (port !== '5432') throw new Error('Session pooler 주소를 골라 주세요(끝이 :5432/postgres).')
  return { host, port: Number(port), user, database }
}

/** 서버가 진짜 Supabase인지 인증서로 확인한다. 확인하지 못하면 연결하지 않는다. */
export function connect({ host, port, user, database }: Target, password: string) {
  const ca = readFileSync(new URL('supabase-ca.pem', import.meta.url), 'utf8')
  return postgres({ host, port, user, database, password, max: 1, connect_timeout: 30, onnotice: () => {}, ssl: { ca: [...rootCertificates, ca], rejectUnauthorized: true } })
}

export const readPassword = (user: string) =>
  execFileSync('/usr/bin/security', ['find-generic-password', '-s', LABEL, '-a', user, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\n$/, '')

export function notify(message: string) {
  try {
    execFileSync('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title "하자 관리 DB 백업"', '-e', 'end run', message], { stdio: 'ignore' })
  } catch {
    // 알림을 못 띄워도 백업은 계속한다.
  }
}

export async function ask(question: string): Promise<string> {
  const lines = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await lines.question(question)).trim()
  } finally {
    lines.close()
  }
}
