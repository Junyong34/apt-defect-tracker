# 하자 관리

우리 아파트 입주민이 하자를 등록하고 관리하는 웹사이트. React + Vite, Astryx UI, Supabase 로그인, Cloudflare Workers 배포.

## 시작하기

Node.js 24.12 이상이 필요하다.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Supabase 설정이 비어 있으면 개발 서버는 가짜 데이터로 도는 초안을 띄운다. 화면의 "초안 메뉴"에서 입주민, 승인 대기, 관리자, 최고 관리자로 바꿔 볼 수 있다. `.env.local`의 `VITE_DEV_SESSION`(`signedOut`, `pending`, `resident`, `admin`, `superAdmin`)으로 처음 볼 사람을 고른다.

도면은 저장소에 올리지 않는다. `private/floorplans/`에 `74A.png`, `74A-mirrored.png`, `74A.json`을 두면 초안에 나오고, 없으면 지어낸 예시 도면이 나온다.

Supabase를 연결하려면 프로젝트를 만들고 Authentication에서 이메일 로그인과 이메일 인증(Confirm email)을 켠 뒤, 설정 값을 `.env.local`에 넣는다. 이메일 인증을 끄면 남의 이메일로도 가입할 수 있으니 끄지 않는다. Supabase 기본 메일은 시간당 2통이고 팀원에게만 가므로, 입주민을 받기 전에 별도 메일 발송 서비스(SMTP)를 연결해야 한다. 키마다 찾는 곳과 공개 여부는 `.env.example`에 적혀 있다. 승인 상태를 저장할 곳이 정해지기 전까지 로그인한 계정은 모두 승인 대기로 처리된다(`src/auth/account.ts`).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run lint` / `npm test` | 코드 검사 / 테스트 |
| `npm run build` | 타입 검사와 프로덕션 빌드 |
| `npm run check:dist` | 운영 빌드에 가짜 데이터, 도면, 비밀 값이 섞였는지 확인 |
| `npm run build:demo` | 가짜 데이터로 도는 초안 빌드(`dist-demo`). 배포하지 않는다 |
| `npm run theme` | `src/theme/aptTheme.ts`를 고친 뒤 스타일 다시 만들기 |
| `npm run deploy` | 빌드 후 Cloudflare 배포 (`npx wrangler login` 필요) |

`VITE_` 값은 빌드할 때 들어간다. Cloudflare에서 직접 빌드한다면 빌드 환경 변수에도 같은 값을 넣어야 한다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/app/paths.ts` | 화면 주소 |
| `src/app/routes.tsx` | 입주민과 공통 라우트 |
| `src/app/AdminApp.tsx`, `adminRoutes.tsx` | `/admin` 라우트. 관리자 화면을 열 때만 내려받는다 |
| `src/help` | 화면마다 "사용법" 버튼에 나오는 설명. 새 주소를 추가하면 여기에도 적어야 시험이 통과한다 |
| `src/auth/access.ts` | 권한별 화면 접근 판단 |
| `src/domain/` | 권한 규칙과 입력 검사. 앞으로 만들 Worker도 같은 파일을 쓴다 |
| `src/api/types.ts` | 화면이 데이터를 받는 유일한 통로 |
| `src/api/apiContract.ts` | 서버가 지켜야 할 권한 약속 시험. Worker에도 그대로 돌린다 |
| `src/demo/` | 초안용 가짜 서버와 가짜 데이터. 운영 빌드에는 들어가지 않는다 |
| `src/layouts/`, `src/pages/` | 레이아웃과 화면 |
| `public/_headers` | 검색엔진 색인 차단, 보안 헤더 |

화면 접근 판단은 편의 기능일 뿐 보안이 아니다. 데이터 권한은 서버에서 따로 검사해야 한다.

지금의 보안 시험은 규칙과 가짜 서버를 확인할 뿐이다. 실제 보안은 Worker를 만들고 같은 시험을 거기에 돌린 뒤에야 확인된다. 남은 항목은 `src/demo/demoApi.test.ts`의 `todo`에 있다.
