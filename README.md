# 하자 관리

우리 아파트 입주민이 하자를 등록하고 관리하는 웹사이트. React + Vite, Astryx UI, Firebase 로그인, Cloudflare Workers 배포.

## 시작하기

Node.js 24.12 이상이 필요하다.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Firebase 없이 화면을 보려면 `.env.local`의 `VITE_DEV_SESSION`에 `pending`, `resident`, `admin` 중 하나를 넣는다. 개발 서버에서만 동작한다.

Firebase를 연결하려면 콘솔에서 웹 앱을 만들고 Authentication의 이메일/비밀번호 로그인을 켠 뒤, 설정 값을 `.env.local`에 넣는다. 승인 상태를 저장할 곳이 정해지기 전까지 로그인한 계정은 모두 승인 대기로 처리된다(`src/auth/account.ts`).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run lint` / `npm test` | 코드 검사 / 테스트 |
| `npm run build` | 타입 검사와 프로덕션 빌드 |
| `npm run deploy` | 빌드 후 Cloudflare 배포 (`npx wrangler login` 필요) |

`VITE_` 값은 빌드할 때 들어간다. Cloudflare에서 직접 빌드한다면 빌드 환경 변수에도 같은 값을 넣어야 한다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/app/paths.ts` | 화면 주소 |
| `src/app/routes.tsx` | 입주민과 공통 라우트 |
| `src/app/AdminApp.tsx` | `/admin` 라우트. 관리자 화면을 열 때만 내려받는다 |
| `src/auth/access.ts` | 권한별 화면 접근 판단 |
| `src/layouts/`, `src/pages/` | 레이아웃과 화면 |
| `public/_headers` | 검색엔진 색인 차단, 보안 헤더 |

화면 접근 판단은 편의 기능일 뿐 보안이 아니다. 데이터 권한은 서버에서 따로 검사해야 한다.
