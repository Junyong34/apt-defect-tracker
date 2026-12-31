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
  'Google 서비스 계정': 'private_key_id',
  '개인 키': '-----BEGIN PRIVATE KEY',
}
const forbiddenFile = /(74|59|84)[A-E]?.*\.(png|jpe?g|webp|json)$|DemoRoot|\.map$/i

const problems = []
for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  if (forbiddenFile.test(entry.name)) problems.push(`${path}: 있으면 안 되는 파일`)
  if (!/\.(js|css|html|json|txt)$/.test(entry.name)) continue
  const text = readFileSync(path, 'utf8')
  for (const [name, needle] of Object.entries(forbiddenText)) if (text.includes(needle)) problems.push(`${path}: ${name}`)
}

const headers = existsSync(join(dir, '_headers')) ? readFileSync(join(dir, '_headers'), 'utf8') : ''
for (const header of ['X-Robots-Tag: noindex', 'X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff']) {
  if (!headers.includes(header)) problems.push(`_headers: ${header} 없음`)
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${dir}: 초안 코드, 도면, 비밀 값이 없습니다.`)
