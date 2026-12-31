// 맥에 자동 백업을 켠다. 다시 실행하면 주소와 비밀번호를 새로 받는다.
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_DIR, ask, BACKUP_DIR, CONFIG, LABEL, notify, parseTarget, readConfig, type Config } from './mac.ts'

const fail = (message: string): never => {
  console.error(message)
  process.exit(1)
}
if (process.platform !== 'darwin') fail('자동 백업은 맥에서만 켤 수 있습니다.')
// 백업 파일에는 입주민의 이름, 이메일, 동·호수가 그대로 들어 있다.
if (!execFileSync('/usr/bin/fdesetup', ['status'], { encoding: 'utf8' }).includes('FileVault is On')) {
  fail('맥의 디스크 암호화(FileVault)가 꺼져 있습니다. 시스템 설정 > 개인정보 보호 및 보안 > FileVault에서 켠 뒤 다시 실행해 주세요.')
}

console.log('Supabase에서 하자 관리 프로젝트를 열고 위쪽 Connect > Session pooler의 주소를 복사하세요. 비밀번호 자리는 그대로 두면 됩니다.')
const target = parseTarget(await ask('주소: '))
console.log('\nDB 비밀번호를 두 번 입력하세요. 화면에 보이지 않고 이 맥의 키체인에만 저장됩니다.')
// -w를 값 없이 마지막에 두면 security가 직접 묻는다. 비밀번호가 명령 기록이나 다른 프로그램에 보이지 않는다.
if (spawnSync('/usr/bin/security', ['add-generic-password', '-U', '-s', LABEL, '-a', target.user, '-w'], { stdio: 'inherit' }).status !== 0) fail('비밀번호를 저장하지 못했습니다.')

// 저장소 폴더를 옮기거나 다른 브랜치로 바꿔도 백업이 멈추지 않도록 따로 복사해 둔다.
const app = join(APP_DIR, 'app')
rmSync(app, { recursive: true, force: true })
mkdirSync(app, { recursive: true, mode: 0o700 })
cpSync(fileURLToPath(new URL('.', import.meta.url)), app, { recursive: true })
cpSync(fileURLToPath(new URL('../../node_modules/postgres', import.meta.url)), join(app, 'node_modules', 'postgres'), { recursive: true })
writeFileSync(join(app, 'package.json'), '{ "type": "module" }\n')
const config: Config = { ...target, startedOn: existsSync(CONFIG) ? readConfig().startedOn : new Date().toISOString() }
writeFileSync(CONFIG, JSON.stringify(config, null, 2), { mode: 0o600 })

// brew로 올려도 바뀌지 않는 주소를 쓴다.
const node = execFileSync('/bin/sh', ['-c', 'command -v node'], { encoding: 'utf8' }).trim()
const run = join(app, 'run.ts')
console.log('\n첫 백업을 만듭니다.')
if (spawnSync(node, [run], { stdio: 'inherit' }).status !== 0) fail('첫 백업에 실패해 자동 실행은 켜지 않았습니다. 주소와 비밀번호를 확인하고 다시 실행해 주세요.')

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
// node가 없어지면 조용히 멈추므로 그때도 알린다.
const script = 'if [ -x "$0" ]; then exec "$0" "$1" --scheduled; fi; exec /usr/bin/osascript -e \'display notification "node를 찾지 못해 백업이 멈췄습니다. npm run backup:setup을 다시 실행하세요." with title "하자 관리 DB 백업"\''
const log = join(APP_DIR, 'log.txt')
const plist = join(homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`)
mkdirSync(join(homedir(), 'Library', 'LaunchAgents'), { recursive: true })
writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array>${['/bin/sh', '-c', script, node, run].map((part) => `<string>${xml(part)}</string>`).join('')}</array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`)
const domain = `gui/${process.getuid!()}`
spawnSync('/bin/launchctl', ['bootout', `${domain}/${LABEL}`], { stdio: 'ignore' })
if (spawnSync('/bin/launchctl', ['bootstrap', domain, plist], { stdio: 'inherit' }).status !== 0) fail('자동 실행을 켜지 못했습니다. 잠시 뒤 다시 실행해 주세요.')
notify('자동 백업이 켜졌습니다. 문제가 생기면 이렇게 알려 드립니다.')
console.log(`\n자동 백업을 켰습니다. 처음 3개월은 매일, 그다음은 7일마다 ${BACKUP_DIR}에 저장합니다.`)
console.log('방금 알림이 보이지 않았다면 시스템 설정 > 알림에서 "스크립트 편집기"를 허용해 주세요.')
