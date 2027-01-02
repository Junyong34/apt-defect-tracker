// 운영 빌드에 초안용 코드, 가짜 사람, 도면, 비밀 값이 섞이지 않았는지 확인한다.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'dist'
if (!existsSync(join(dir, 'index.html'))) {
  console.error(`${dir}이(가) 없습니다. 먼저 빌드하세요.`)
  process.exit(1)
}

const forbiddenText = {
  '초안 메뉴': '초안 메뉴',
  '가짜 회원': '김하늘',
  '가짜 회원 id': 'u-suspended',
  '개인 키': '-----BEGIN PRIVATE KEY',
}
// Supabase 비밀 키는 RLS를 무시한다. 예전 형식(service_role)은 JWT 안에 역할이 적혀 있다.
function hasSupabaseSecret(text) {
  if (/sb_secret_[\w-]{8,}/.test(text)) return true
  return [...text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\./g)].some(([, payload]) =>
    Buffer.from(payload, 'base64url').toString().includes('service_role'),
  )
}
const forbiddenFile = /(74|59|84)[A-E]?.*\.(png|jpe?g|webp|json)$|DemoRoot|\.map$/i

const problems = []
for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  if (forbiddenFile.test(entry.name)) problems.push(`${path}: 있으면 안 되는 파일`)
  if (!/\.(js|css|html|json|txt)$/.test(entry.name)) continue
  const text = readFileSync(path, 'utf8')
  if (hasSupabaseSecret(text)) problems.push(`${path}: Supabase 비밀 키`)
  for (const [name, needle] of Object.entries(forbiddenText)) if (text.includes(needle)) problems.push(`${path}: ${name}`)
}

const headers = existsSync(join(dir, '_headers')) ? readFileSync(join(dir, '_headers'), 'utf8') : ''
for (const header of ['X-Robots-Tag: noindex', 'X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff']) {
  if (!headers.includes(header)) problems.push(`_headers: ${header} 없음`)
}

if (!readFileSync(join(dir, 'index.html'), 'utf8').includes('script-src &#39;self&#39;;')) problems.push('index.html: Content-Security-Policy 없음')

// 기본값이 'none'이라 이 줄이 없으면 manifest를 읽지 못해 홈 화면에 설치할 수 없다.
if (!readFileSync(join(dir, 'index.html'), 'utf8').includes('manifest-src &#39;self&#39;')) problems.push('index.html: manifest-src 없음')

// 처음에 받지 않는 파일은 다시 배포한 뒤 열어 둔 화면에서 못 불러온다. lazyPage로 새로고침을 처리한 관리자 화면만 허락한다.
const indexHtml = readFileSync(join(dir, 'index.html'), 'utf8')
for (const name of readdirSync(join(dir, 'assets'))) {
  if (name.endsWith('.js') && !indexHtml.includes(name) && !name.startsWith('AdminApp-')) problems.push(`assets/${name}: 나중에 따로 불러오는 파일`)
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${dir}: 초안 코드, 도면, 비밀 값이 없습니다.`)
