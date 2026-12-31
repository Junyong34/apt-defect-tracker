// 화면을 빌드할 때 쓴 것과 같은 Supabase 주소와 공개 키를 Worker에도 넣어 배포한다.
import { spawnSync } from 'node:child_process'
import { loadEnv } from 'vite'

const names = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']
const env = loadEnv('production', process.cwd(), 'VITE_')
const missing = names.filter((name) => !env[name])
if (missing.length > 0) {
  console.error(`${missing.join(', ')} 값이 없습니다. .env.local이나 빌드 환경 변수에 넣어 주세요.`)
  process.exit(1)
}
const vars = names.flatMap((name) => ['--var', `${name}:${env[name]}`])
const { status } = spawnSync('npx', ['wrangler', 'deploy', ...vars, ...process.argv.slice(2)], { stdio: 'inherit', shell: process.platform === 'win32' })
process.exit(status ?? 1)
