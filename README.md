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

도면은 저장소에 올리지 않는다. `private/floorplans/`에 `74A.png`, `74A-mirrored.png`, `74A.json`처럼 타입마다 세 파일을 두면 초안에 나오고, 없으면 지어낸 예시 도면이 나온다.

## Supabase 연결

회원가입, 이메일 인증, 관리자 승인, 권한이 연결되어 있다. 하자 글의 등록, 조회, 수정, 승인도 실제 DB에 저장된다. 도면도 DB에 있고 로그인한 사람만 받는다. 사진 파일은 비공개 R2에 있고 Worker가 권한을 확인한 뒤 내준다. `.env.local`에 공개 값 두 개를 넣으면 개발 서버가 초안 대신 실제 서버를 쓴다.

DB를 바꾸는 일은 권한이 있는 사람이 자기 컴퓨터에서 한다. 비밀 키와 DB 비밀번호는 저장소, 메시지, 화면 코드에 적지 않는다.

```bash
npx supabase login
npx supabase link --project-ref <프로젝트 번호>
npx supabase db push --remote                 # supabase/migrations의 표와 함수를 만든다
npx supabase db query --remote -f units.sql   # 동·호수 표. 저장소에 올리지 않는다
npx supabase db query --remote -f floorplans-74A.sql   # 도면과 방 위치. 타입마다 한 파일. 저장소에 올리지 않는다
npx supabase db query --remote -f move-in-guide.sql     # 입주안내문 내용. 다시 실행하면 새 내용으로 바뀐다. 저장소에 올리지 않는다
```

`--remote`를 빼면 실제 프로젝트가 아니라 내 컴퓨터의 시험용 DB로 간다. Supabase에 GitHub 저장소가 연결되어 있으면 `main`에 병합할 때 `supabase/migrations`가 실제 DB에 바로 적용되므로 `db push`는 필요 없다.

대시보드의 Authentication에서 확인할 것:

- Sign In / Providers > Email: Confirm email 켜기, Minimum password length 10, Secure password change 켜기. 이메일 인증을 끄면 남의 이메일로도 가입할 수 있다.
- Sign In / Providers > Allow anonymous sign-ins: 켜기. 빠른 가입이 기기마다 익명 로그인을 하나씩 만든다. 꺼 두면 빠른 가입만 "준비 중"이라고 나오고 이메일 가입은 그대로 된다.
- URL Configuration: Site URL은 사이트 주소, Redirect URLs에 `<사이트 주소>/new-password`와 개발용 `http://localhost:5173/new-password`.
- SMTP: 기본 메일은 시간당 2통이고 팀원에게만 간다. 입주민을 받기 전에 별도 메일 발송 서비스를 연결한다.

첫 최고 관리자는 사이트에서 가입하고 로그인한 뒤 한 번만 직접 지정한다. 그다음부터는 사이트의 회원 화면에서 한다.

```bash
npx supabase db query --remote "select private.first_super_admin('이메일')"
```

## 빠른 가입

이메일 없이 동·호수, 카페 닉네임, 간편번호 6자리로 가입한다. 신청하면 나오는 신청번호를 입주민이 카페에 댓글로 남기고, 관리자가 맞춰 본 뒤 승인한다(`supabase/migrations/20261231190000_quick_join.sql`).

- 기기마다 Supabase 익명 로그인으로 세션을 만들고, DB 함수가 그 기기를 회원에게 연결한다. 연결되지 않은 익명 세션은 아무것도 하지 못한다. 간편번호를 Supabase 비밀번호로 쓰면 로그인 API에 직접 넣어 보며 시도 제한을 피할 수 있어 그렇게 하지 않는다.
- 한 회원에 15분에 5번, 하루에 10번, 한 접속 주소에서 한 시간에 20번까지 틀릴 수 있다. 막혀도 이미 로그인한 기기는 그대로 쓴다.
- 번호를 잊으면 같은 동·호수와 닉네임으로 다시 신청한다. 승인하면 번호만 바뀌고 전에 쓰던 기기는 모두 로그아웃된다.
- 빠른 가입 회원은 관리자가 될 수 없다.
- 사용자를 정리한다고 Supabase의 익명 사용자를 지우면 그 기기는 로그아웃된다.

## 사진 저장소 (Cloudflare R2)

버킷 이름은 `apt-defect-photos`다(`wrangler.jsonc`). 다른 이름으로 만들었다면 그 파일을 고친다. 버킷이 없으면 배포가 실패한다. 버킷의 Public Development URL과 Custom Domain은 켜지 않는다. 켜면 권한 검사 없이 사진이 열린다.

- 올리기: 브라우저가 긴 변 1,600px JPEG로 줄인다(위치 정보도 사라진다) → `POST /api/photos` → Worker가 크기와 형식을 보고 DB(`begin_photo`)에 허락을 받은 뒤 R2에 저장한다.
- 보기: `GET /api/photos/<id>` → DB(`open_photo`)가 허락하면 Worker가 파일을 내준다.
- Worker에는 비밀 키가 없다. 요청한 사람의 로그인 토큰을 그대로 DB에 보내고, 권한은 DB가 판단한다.
- 무료 10GB를 넘으면 요금이 나오므로 9GB에서 새 사진을 막는다(`begin_photo`). 글은 계속 등록된다. DB에 적힌 사진 크기의 합으로 세므로 이 버킷에 다른 파일을 넣으면 그만큼은 세지 못한다.
- 글이나 목록에서 뺀 사진도 파일은 남는다. 파일을 지우는 것은 아래의 완전 삭제뿐이다.

실제 서버로 사진까지 개발할 때는 한 번 `npm run build`한 뒤 터미널 두 개에서 `npm run dev:api`와 `npm run dev`를 켠다. 이때 사진 파일은 실제 R2가 아니라 내 컴퓨터(`.wrangler`)에 저장되지만, 사진 기록은 `.env.local`이 가리키는 DB에 남는다. 실제 DB를 가리키면 사이트에서 열리지 않는 사진이 생기므로 시험용 Supabase를 쓴다.

## 개인정보 완전 삭제

입주민이 자기 정보를 지워 달라고 요청했을 때만 쓴다. 평소의 글 삭제는 그대로 표시만 남긴다. 최고 관리자만 할 수 있고 되돌릴 수 없다(`supabase/migrations/20261231200000_erase_member.sql`).

1. 본인이 요청한 것이 맞는지 확인한다.
2. 관리자 화면의 회원 > 전체 회원 > 자세히에서 일시 정지한다. 승인된 회원과 관리자는 바로 지울 수 없다.
3. 다시 자세히를 열어 "완전 삭제"를 누르고, 건수를 확인한 뒤 회원 이름을 그대로 적는다. 같은 집에 다른 회원이 있으면 그 집 글과 사진을 남길지 함께 지울지 고른다.

- 지우는 것: 가입 정보, 로그인 계정, 글과 바뀐 기록, 사진(R2 파일 포함), 빠른 가입의 기기와 번호, 관리자 변경 기록에 있는 이름. "회원 완전 삭제"라는 기록에는 건수만 남는다.
- 사진 파일은 DB에서 지운 다음 Worker가 지운다(`POST /api/erased-photos`). 실패하면 회원 화면 위에 남은 파일 수가 나오고, 거기서 다시 지운다.
- 지우지 못하는 것: 다른 사람이 글이나 사유에 직접 적은 이름, 이미 인쇄한 리포트, 메일함에 남은 인증 메일, DB 백업 파일(아래 "DB 백업"), 이메일만 인증하고 사이트에 로그인한 적이 없는 계정(Supabase 대시보드에서 지운다).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run dev:api` | 개발용 사진 Worker. `npm run dev`가 `/api` 요청을 여기로 보낸다 |
| `npm run lint` / `npm test` | 코드 검사 / 테스트 |
| `npm run test:db` | 시험용 Supabase에 실제로 요청하는 권한과 보안 시험. Docker를 켜고 `npx supabase start`를 먼저 실행한다 |
| `npm run build` | 타입 검사와 프로덕션 빌드 |
| `npm run check:dist` | 운영 빌드에 가짜 데이터, 도면, 비밀 값이 섞였는지 확인 |
| `npm run build:demo` | 가짜 데이터로 도는 초안 빌드(`dist-demo`). 배포하지 않는다 |
| `npm run theme` | `src/theme/aptTheme.ts`를 고친 뒤 스타일 다시 만들기 |
| `npm run deploy` | 빌드 후 Cloudflare 배포 (`npx wrangler login` 필요) |
| `npm run backup:setup` | 이 맥에 DB 자동 백업 켜기. 비밀번호를 바꿨을 때도 다시 실행한다 |
| `npm run backup` | DB 백업을 지금 한 번 만들기 |
| `npm run backup:restore -- <파일>` | 백업을 빈 프로젝트에 되돌리기 |
| `npm run backup:report` | 백업 파일의 개수, 용량, 디스크 남은 공간 보기 |
| `npm run backup:clean -- <일수>` | 그 일수가 지난 백업을 확인받고 지우기. 최근 5개는 남긴다 |

`VITE_` 값은 빌드할 때 들어간다. Cloudflare에서 직접 빌드한다면 빌드 환경 변수에도 같은 값을 넣어야 한다.

## 버튼으로 배포하기

GitHub의 Actions > 배포 > Run workflow를 누르면 `main`을 검사하고 빌드해 Cloudflare에 올린다. 자동으로는 돌지 않는다. DB는 여기서 바꾸지 않는다.

처음 한 번 저장소의 Settings > Environments에서 `production` 환경을 만들고 다음을 넣는다.

- Deployment branches and tags: Selected branches에 `main`만 추가한다. 다른 브랜치에서 토큰을 꺼내 쓰지 못하게 한다.
- Environment secrets: `CLOUDFLARE_API_TOKEN`. Cloudflare의 "Edit Cloudflare Workers" 틀로 만들고 배포할 계정 하나로 좁힌다. R2 사진까지 읽을 수 있는 토큰이므로 저장소의 다른 곳이나 메시지에 적지 않는다.
- Environment variables: `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.

## DB 백업

Supabase 무료 요금제에는 자동 백업이 없어서 맥 한 대가 대신 만든다. `npm run backup:setup`을 한 번 실행하면 처음 3개월은 매일, 그다음은 7일마다 `~/apt-defect-backup`에 파일이 생긴다.

- 맥이 켜져 있고 로그인되어 있을 때만 만든다. 한 시간마다 확인해서 꺼져 있던 날의 몫은 다시 켰을 때 만들고, 예정일을 이틀 넘기면 알림을 띄운다.
- 파일에는 입주민의 이름, 이메일, 동·호수, 암호화된 비밀번호가 들어 있다. 저장소, 메신저, 공유 드라이브에 올리지 않는다. 파일 자체는 암호화하지 않으므로 맥의 FileVault가 꺼져 있으면 설정이 멈춘다.
- DB 비밀번호는 맥의 키체인에만 있다. GitHub와 Cloudflare에는 넣지 않는다.
- 35일이 지난 파일은 지우고 최근 5개는 늘 남긴다. 그래서 DB에서 지운 개인정보도 한동안 백업에 남는다. 복구하면 그 백업 뒤에 완전 삭제한 회원이 되살아나므로, 요청받은 내역을 보고 다시 완전 삭제한다. 사진 파일은 되살아나지 않는다.
- 사진 파일은 R2에만 있고 백업에 들어가지 않는다. 표와 함수, 대시보드 설정도 들어가지 않는다.
- 설정할 때 프로그램을 `~/Library/Application Support/apt-defect-backup`에 복사한다. `scripts/backup`을 고쳤다면 설정을 다시 실행한다. 기록은 같은 폴더의 `log.txt`에 있다.
- 끄기: `launchctl bootout gui/$(id -u)/apt-defect-backup` 후 `~/Library/LaunchAgents/apt-defect-backup.plist` 삭제.

복구는 새 Supabase 프로젝트에 한다. 내용이 있는 프로젝트에는 덮어쓰지 않는다.

1. 새 프로젝트를 만들고 `npx supabase link`와 `npx supabase db push --remote`로 표를 만든다. `units.sql`과 도면은 백업에 들어 있으므로 넣지 않는다.
2. `npm run backup:restore -- ~/apt-defect-backup/<파일>`
3. "Supabase 연결"의 대시보드 설정을 다시 하고, `.env.local`의 주소와 공개 키를 바꿔 `npm run deploy`를 한다. 회원은 전에 쓰던 비밀번호로 다시 로그인한다.
4. `npm run backup:setup`을 다시 실행해 새 프로젝트를 백업하게 한다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/app/paths.ts` | 화면 주소 |
| `src/app/routes.tsx` | 입주민과 공통 라우트 |
| `src/app/AdminApp.tsx`, `adminRoutes.tsx` | `/admin` 라우트. 관리자 화면을 열 때만 내려받는다 |
| `src/components/PagedList.tsx` | 관리자 목록의 한 쪽과 쪽 번호. 거르기와 검색은 DB 함수(`admin_*_page`)가 하고 20줄씩만 내려온다 |
| `src/help` | 화면마다 "사용법" 버튼에 나오는 설명. 새 주소를 추가하면 여기에도 적어야 시험이 통과한다 |
| `src/auth/access.ts` | 권한별 화면 접근 판단 |
| `src/domain/` | 권한 규칙과 입력 검사. DB 함수의 규칙도 이것과 같아야 한다 |
| `src/api/types.ts` | 화면이 데이터를 받는 유일한 통로 |
| `src/api/memberContract.ts` | 회원과 호수의 권한 약속 시험. 가짜 서버와 실제 Supabase에 똑같이 돌린다 |
| `src/api/defectContract.ts` | 하자 글의 권한 약속 시험. 역시 양쪽에 돌린다 |
| `src/api/floorplanContract.ts` | 도면의 권한 약속 시험. 역시 양쪽에 돌린다 |
| `src/api/photoContract.ts` | 사진의 권한 약속 시험. 역시 양쪽에 돌린다 |
| `src/api/eraseContract.ts` | 완전 삭제의 권한 약속 시험. 역시 양쪽에 돌린다 |
| `worker/index.ts` | 사진을 올리고 내주고, 완전 삭제한 회원의 파일을 지우는 Worker. `/api/*`만 받는다 |
| `supabase/migrations/` | 표와 권한 함수. 권한은 여기서 최종 판단한다 |
| `supabase/tests/` | 실제 Supabase에 보내는 권한 시험과 공격 시험 |
| `scripts/backup/` | DB 백업과 복구. `supabase-ca.pem`은 Supabase 서버를 확인하는 공개 인증서 |
| `src/demo/` | 초안용 가짜 서버와 가짜 데이터. 운영 빌드에는 들어가지 않는다 |
| `src/layouts/`, `src/pages/` | 레이아웃과 화면 |
| `public/_headers` | 검색엔진 색인 차단, 보안 헤더 |

화면 접근 판단은 편의 기능일 뿐 보안이 아니다. 데이터 권한은 서버에서 따로 검사해야 한다.

표는 밖에서 닿지 않는 `private`에 있고, 화면은 `public`의 함수만 부른다. 함수를 추가하면 `grant`를 적고 `memberContract.ts`, `defectContract.ts`, `floorplanContract.ts` 중 한 곳에 필요한 권한을 적어야 시험이 통과한다. 하자 글은 완전 삭제가 아니면 DB에서 지울 수 없고(트리거가 막음) `deleted_at`만 채우며, 바뀐 항목의 이전 값은 `private.defect_changes`에 남는다. 사진의 서버 시험은 남아 있으며 `src/demo/demoApi.test.ts`의 `todo`에 있다.
