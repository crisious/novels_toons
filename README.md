# Novels&Toons

**한국어** · [English](README.en.md) · [中文](README.zh-CN.md) · [日本語](README.ja.md)

**직접 쓰고 바로 연재하는 정적 AI 웹소설·웹툰 서재**

브라우저에 내장된 **집필실**에서 원고를 쓰고, **작가 스튜디오**에서 회차 관리·맞춤법 교정·AI 집필을 거쳐 버튼 한 번으로 연재하는 개인 웹소설·웹툰 플랫폼입니다. 별도 서버나 데이터베이스 없이 모든 화면이 정적 파일로 동작하며, 계정과 연재 데이터는 사용자의 브라우저에 안전하게 보관됩니다.

[사이트 열기](https://crisious.github.io/novels_toons/) · [집필에서 연재까지](#집필에서-연재까지) · [화면 구성](#화면-구성) · [로컬 빌드 및 시험](#로컬-빌드-및-시험)

![Novels&Toons 첫 화면. 상단 장르 필터와 대표 연재작 배너 카드들이 나란히 배치되어 있습니다.](docs/images/site-overview.png)

## 집필에서 연재까지

1. **집필실(`/writer/`)이나 스튜디오에서 원고를 집필합니다.** 회차와 작품 위키를 함께 관리하며 글을 쓰면 5초마다 브라우저 저장소에 자동 저장됩니다. 데스크톱 집필실의 프로젝트 내보내기 파일(`.json`)을 불러오거나, Markdown(`.md`·`.txt`) 원고를 집필실 JSON으로 변환해 바로 연재할 수도 있습니다.
2. **작가 스튜디오(`/studio/`)에서 회차와 표기를 점검합니다.** 작성한 원고의 회차 수, 글자 수, 집필 상태, 맞춤법 확인 지점을 한눈에 살피고 회차 쓰기·고치기·순서 바꾸기·내리기와 표지 등록(세로 2:3)을 수행합니다. AI와 함께 쓴 작품에는 ‘AI 협업’ 표시를 붙일 수 있습니다.
3. **AI 집필 에이전트로 회차 초안과 웹툰 콘티를 만듭니다.** Claude(Anthropic), Google Gemini, 또는 OpenAI 호환 API(OpenAI·Ollama·LM Studio 등)에서 추천 모델 칩이나 모델명 직접 입력으로 연결한 뒤, **기획 → 집필 → 퇴고 → 맞춤법 → 요약** 5단계를 실시간 스트리밍 미리보기와 집필실 위키 자동 연동으로 실행할 수 있습니다.
4. **즉시 공개 또는 예약 연재로 발행합니다.** 작가용 주석 블록과 메모 회차는 자동으로 제외되고 구분선은 `* * *`로 정돈됩니다. 회차별 예약 공개 시각(`publishAt`: 즉시·24시간·7일 간격)을 설정하면 독자 화면에는 공개 시각이 지난 회차만 노출되고 스튜디오에서는 예약 배지와 즉시 공개 전환으로 관리할 수 있습니다.

### 내장 맞춤법 교정

자주 틀리는 한국어 표기와 띄어쓰기 60여 가지를 브라우저 안에서 규칙 기반으로 찾아 고칩니다. `물때`·`밀물때`·`썰물때`·`제때`·`한때` 등 복합명사와 `구지봉`·`구지(龜旨)` 같은 경계 오탐을 막는 예외 사전·문맥 가드를 포함하며, 원고 본문은 외부 서버로 전송되지 않습니다.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### 웹툰 제작과 연재

작가 스튜디오의 **웹툰 콘티 스튜디오**에서 한국어 위키백과 소재 조사, AI 콘티 생성, 파이프(`|`) 구분 대본 또는 콘티 JSON 불러오기로 최대 10화(회당 2~12컷) 콘티를 편집하고, 브라우저 Canvas 말풍선·해설 합성(`720×960` JPEG)으로 다운로드 없이 바로 연재하거나 예약 연재할 수 있습니다. 로컬 ComfyUI 파이프라인(`scripts/gen_webtoon.py`)은 `WEBTOON_FONT` 환경변수와 macOS·Linux·Windows 한글 폰트를 자동 탐색합니다.

```sh
python scripts/gen_webtoon.py                   # 콘티(scripts/webtoons/*.json)에서 비어 있는 컷만 생성
python scripts/gen_webtoon.py --only goblin-laundry  # 특정 작품만
python scripts/gen_webtoon.py --letter-only     # 그림은 두고 말풍선만 다시 합성
```

## 화면 구성

| 화면 | 경로 | 주요 기능 |
| --- | --- | --- |
| 첫 화면 | `/` | 편집자 추천 작품, 이 브라우저에서 내가 많이 읽은 작품, 전체 장르 필터(미스터리·라이트노벨·게임·스포츠·대체역사·단편 포함), 최근 읽던 작품 이어 읽기, 19금 작품 숨기기 필터, 전역 단축키(`⌘K`/`Ctrl+K`, `/`)·줄거리 스니펫·방향키 이동 검색, 다크 모드 전환 |
| 내 서재 | `/library/` | 최근 읽은 작품 이어 읽기(개별·전체 기록 지우기, 저장 동의 거부 시 안내), 즐겨찾기 목록·해제, 19금 작품 숨기기 필터 |
| 작품 상세 | `/novel/…`, `/work/?id=…` | 표지 배너, 줄거리, 회차 목록, 즐겨찾기, 이어 읽기, 19금 성인 콘텐츠 열람 확인 게이트, 작품별 OpenGraph·Twitter·Canonical SEO 메타 태그 |
| 뷰어 | `/read/?n=…&e=…` | 상단 독서 진행률 바, 회차별 마지막 스크롤 위치 저장·복원, 키보드 방향키(`←`/`→`) 회차 이동, 슬라이드 회차 목차 드로어(`Esc` 닫기), 명조·고딕·글자 크기·줄간격·본문 폭·배경 테마(기본/세피아/차분한 야간) 맞춤 설정, 세션 중복 조회수 방지, 웹툰 세로 컷, 19금 열람 확인 보호 |
| 작가 스튜디오 | `/studio/` | 집필실 원고 연동(열린 집필실 탭 감지), Markdown(`.md`·`.txt`) 변환·연재, 새 웹소설 시작, 회차 관리(임시 초안·이탈 보호·예약 연재/즉시 공개 전환·웹툰 컷 설명 편집), 웹툰 올리기, **웹툰 콘티 스튜디오**(위키백과 소재 조사·다회차 콘티 표 편집·Canvas 말풍선 합성 바로 연재), 계정별 격리 AI 집필 에이전트(실시간 SSE 스트리밍·집필실 위키 자동 주입·Claude/Gemini/OpenAI 호환·모델 직접 입력), JSON 백업(v2)·복원, 정적 사이트 공개 출판 번들 내보내기 |
| 맞춤법 검사기 | `/spell/` | 붙여 넣은 원고의 표기·띄어쓰기 즉시 교정(복합명사·경계 오탐 보정 포함) |
| 집필실 | `/writer/` | 회차·설정 위키 통합 웹 집필 환경(15MB WASM 초기 로딩 진행 오버레이, `BroadcastChannel`·`storage`·하트비트 기반 탭 간 동시 저장 충돌 방지 가드, [아키텍처 문서](docs/writer-wasm-architecture.md)) |
| 계정 · 정책 · SEO | `/login/`, `/policy/`, `/robots.txt`, `/sitemap.xml` | 필명·비밀번호 확인·정책 동의를 거치는 계정 만들기, 로그인(소금값을 섞은 PBKDF2 저장), 비밀번호 바꾸기·계정 지우기, 계정별 작품 관리, 운영 정책 안내 및 열람 기록 동의 설정, 정적 `robots.txt`·`sitemap.xml` 및 페이지당 단일 `<h1>` 접근성 구조 |

## 로컬 빌드 및 시험

Node.js 20 이상(CI 기준 Node.js 22)에서 Next.js 16 정적 내보내기로 빌드합니다. `main` 브랜치에 푸시하면 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)이 자동으로 검증 후 GitHub Pages에 배포합니다.

```sh
npm install
npm run dev        # 로컬 개발 서버 실행
npm run lint       # ESLint 9 정적 검사
npm test           # Node 단위 테스트 실행 (tests/*.test.mjs)
npm run build      # out/ 폴더에 정적 사이트 생성 (flatten-rsc.mjs 포함)
npm run test:e2e   # 7개 핵심 E2E 테스트 일괄 실행 (out/ 기준)
npx serve out      # 로컬 정적 서버로 미리보기
```

GitHub Pages처럼 하위 경로에서 호스팅할 때는 `NEXT_PUBLIC_BASE_PATH`를 지정해 빌드합니다.

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### 공개 출판 번들 저장소 반영

작가 스튜디오(`/studio/`)에서 개별 또는 전체 연재작을 `novels-toons-publish-bundle.json`으로 내보낸 뒤, 저장소에서 아래 명령으로 정적 파일(`public/novels/`, `public/toons/`, `public/covers/`)과 공식 연재작 메타(`src/lib/novels.js`, `src/lib/novels-episodes.json`, `src/lib/toons.json`)에 중복 없이 반영할 수 있습니다.

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # 스키마·무결성 사전 점검
npm run publish:import -- novels-toons-publish-bundle.json            # 정적 에셋 및 메타 실제 반영
```

### 공식 연재작 품질 검증

작품 메타와 회차 번호, 소설 본문 분량·중복·작업 보고 문구, 웹툰 컷과 대체 텍스트, 표지 파일을 전수 검사합니다.

```sh
npm run validate:catalog                            # 엄격 모드 (빠진 본문·그림도 실패)
npm run validate:catalog -- --allow-pending-assets  # 제작 중: 빠진 파일만 대기로 집계
npm run sync:novels                                 # 소설 본문을 읽어 회차 목록(제목·요약·글자 수)을 맞춤 (-- --check: 미리 보기)
```

준비 중인 작품은 [`src/lib/catalog.json`](src/lib/catalog.json)에서 그 작품의 `published`를 `true`로 바꾸면 홈·검색·상세 페이지·sitemap에 함께 나옵니다. 비공개 작품은 데이터와 콘티만 검사하고 그림 대기는 경고로 알립니다.

작가 스튜디오 기능 시험은 headless Chrome(CDP)으로 macOS·Linux·Windows에서 동작하며, 가짜 AI 서버와 정적 서버를 시험 안에서 띄웠다가 닫습니다. 크롬 실행 파일 경로가 기본값과 다르면 `CHROME_PATH` 환경 변수로 지정할 수 있습니다.

```sh
npm run test:e2e                               # 아래 7개 E2E를 순서대로 실행
node scripts/e2e/studio-e2e.mjs local          # 로그인·연재·웹툰·AI 에이전트·백업 (out/ 폴더 기준)
node scripts/e2e/studio-manage-e2e.mjs         # 회차 관리·웹툰 컷 편집·그림 포함 백업
node scripts/e2e/account-e2e.mjs               # 계정 만들기·로그인·비밀번호 바꾸기·계정 지우기·계정별 작품
node scripts/e2e/md-import-e2e.mjs             # MD 원고 → 집필실 JSON 변환·바로 연재·다시 올려 업데이트·집필실로 보내기
node scripts/e2e/phase2-e2e.mjs                # 2단계 통합 (제목 수정·alt 보존·계정 격리·출판 번들·내 서재·19금 필터/게이트)
node scripts/e2e/phase3-e2e.mjs                # 3단계 통합 (콘티 Canvas 바로 연재·예약 연재·AI 스트리밍/위키 연동·집필실 충돌 방지)
node scripts/e2e/phase4-e2e.mjs                # 4단계 통합 (뷰어 진행률/목차/테마/방향키/중복조회 방지·검색 단축키/줄거리·SEO·단일 h1)
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # 배포된 사이트
```

<details>
<summary>ComfyUI 표지 일괄 생성 및 코드 구조</summary>

공식 연재작 표지는 로컬 ComfyUI(Z-Image Turbo)와 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 프롬프트로 생성합니다.

```sh
python scripts/gen_covers.py                       # 비어 있는 표지만 생성
python scripts/gen_covers.py --force               # 전체 표지 재생성
python scripts/gen_covers.py --only archive-of-ash-crown --force   # 특정 작품만 재생성
```

지금 공개 중인 소설 표지는 헤드리스 Chrome으로 그린 임시 표지입니다(`npm run covers:temp`). 같은 파일 이름으로 바꾼 뒤 `npm run covers:temp -- --og-only`를 실행하면 링크 미리보기 그림(`public/og/`)까지 교체됩니다.

- [`src/app/`](src/app/) · [`src/components/`](src/components/): Next.js App Router 페이지와 헤더·표지·검색·맞춤법·계정·회차 관리 UI 컴포넌트
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js): 집필실 원고 및 Markdown(`.md`·`.txt`) → 독자용 연재 회차 변환기
- [`src/lib/agent.js`](src/lib/agent.js): 기획→집필→퇴고→맞춤법→요약 AI 집필 에이전트와 웹툰 콘티 작성
- [`src/lib/imagestore.js`](src/lib/imagestore.js): 작가가 올린 웹툰 컷의 IndexedDB 저장소
- [`src/lib/account.js`](src/lib/account.js): 소금값(salt) 기반 PBKDF2 로컬 계정 인증·관리
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/): 콘티 → 컷 그림 → 말풍선 → 회차 폴더 제작 도구와 웹툰 4편 콘티·명세(공개 1편 50화 + 준비 중 3편 30화)
- [`src/lib/spell.js`](src/lib/spell.js): 한국어 표기·띄어쓰기 규칙 교정 엔진
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js): 브라우저 `localStorage` 저장소·동의 상태 관리 및 공식 연재작 카탈로그([`catalog.json`](src/lib/catalog.json))
- [`docs/bibles/`](docs/bibles/): 공식 웹소설 48편의 설정집(인물 말투·호칭, 세계관, 회차별 플롯) — 웹툰 콘티·명세 4편과 함께 전체 52편 구성
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/): 내장 웹 집필실, 작품 표지, 웹툰 컷 에셋
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs): 정적 호스팅 호환용 RSC 산출물 경로 보정 스크립트

</details>

## 참고 사항

- 작가 계정과 연재 작품은 **현재 브라우저에만** 저장됩니다. 동일 브라우저에서 여러 계정을 사용하더라도 연재 작품·AI 집필 설정(API 키)·AI 초안은 계정별로 격리되며, 다른 기기나 브라우저로 옮길 때는 집필실 서재·즐겨찾기·이어 읽기까지 담는 v2 **백업 파일 만들기 / 되살리기**를 사용하세요.
- JSON 백업 파일에는 브라우저(`IndexedDB`)에 저장된 웹툰 컷 이미지도 Base64 형식으로 함께 백업·복원됩니다. 다만 웹툰 컷은 브라우저 저장용으로 폭 720px 리사이즈 및 JPEG 압축이 적용되므로, 고해상도 원본 이미지는 별도로 보관하는 것을 권장합니다.
- AI 집필 에이전트는 사용자가 직접 API 키 또는 서버 주소를 입력해 실행할 때만 입력한 줄거리·회차 문맥을 사용자가 선택한 외부 LLM API로 직접 전송합니다.
- 첫 화면에는 이 사이트가 직접 기획한 오리지널 공식 연재작(공개 49편: 웹소설 48편 490화 + 웹툰 1편 《유리탑의 마지막 시계공》 50화 = 총 540화)이 함께 실립니다. 전체 52편(설정집 48편 + 웹툰 콘티·명세 4편) 중 준비 중인 웹툰 3편은 비공개 상태입니다. 조회수는 이 브라우저에서 읽은 횟수만 세고 0일 때는 표시하지 않습니다. 홈의 추천 작품은 `src/lib/catalog.json`에 적힌 순서이며 순위가 아닙니다. 스튜디오 설정의 **공식 연재작 함께 표시**를 끄면 내 스튜디오 작품만 볼 수 있습니다.

<details>
<summary>공개 공식 연재작 49편 목록 (웹소설 48편 490화 + 웹툰 1편 50화 = 총 540화)</summary>

| 작품명 | 작가 | 장르 | 회차 |
| --- | --- | --- | --- |
| 열 시 전에 초록불 | 편서윤 | 웹소설 · 미스터리 | 10화 완결 |
| 책등 | 서지담 | 미스터리 | 10화 완결 |
| 유리탑의 마지막 시계공 (웹툰) | 윤시월 | 판타지 · 미스터리 · 로맨스 | 50화 완결 |
| 마지막 클릭 | 문가온 | 웹소설 | 10화 완결 |
| 물꼬 | 탁지유 | 미스터리 · SF | 10화 완결 |
| 잿빛 왕관의 기록관 | 서윤하 | 판타지 · 미스터리 | 12화 연재 중 |
| 뒷모습 | 조서완 | 웹소설 | 10화 완결 |
| 원본 없음 | 하승연 | 미스터리 · SF | 10화 완결 |
| 숨소리 | 한유담 | 웹소설 · 미스터리 | 10화 완결 |
| 밖으로 나간 문장 | 최승아 | 미스터리 | 10화 완결 |
| 옷깃 | 권유하 | 웹소설 | 10화 완결 |
| 한 줄 | 윤하민 | 게임 · 웹소설 | 10화 완결 |
| 손자국 | 임소현 | 미스터리 | 10화 완결 |
| 정상 범위 | 정해담 | 미스터리 · SF | 10화 완결 |
| 설치 전 | 설아린 | 웹소설 | 10화 완결 |
| 감자적 | 강나루 | 웹소설 · 미스터리 | 10화 완결 |
| 종남산 끝자락의 찻집 주인 | 묵향재 | 무협 · 판타지 | 12화 완결 |
| 멈춘 팔의 허가증 | 태윤성 | 미스터리 · SF | 10화 완결 |
| 나머지 24 | 도하준 | 웹소설 · 미스터리 | 10화 완결 |
| 수정 | 연서진 | 웹소설 | 10화 완결 |
| 개키는 손 | 엄다정 | 웹소설 · SF | 10화 완결 |
| 폐기된 공작부인의 회계장부 | 클레어 한 | 로맨스판타지 · 로맨스 | 12화 연재 중 |
| 오프 | 배은솔 | 웹소설 | 10화 완결 |
| 눈금 | 하진우 | 웹소설 | 10화 완결 |
| 혼잣말 | 유채원 | 미스터리 | 10화 완결 |
| 가지 않는다 | 민서하 | 게임 · 판타지 | 10화 완결 |
| 손 없는 날 | 구태윤 | 웹소설 · 미스터리 | 10화 완결 |
| 파란 글자는 추정 | 노유진 | 미스터리 · SF | 10화 완결 |
| 절임 | 신소담 | 웹소설 | 10화 완결 |
| 딸깍 | 윤다온 | 웹소설 · 미스터리 | 10화 완결 |
| 7번 | 진태하 | 미스터리 · SF | 10화 완결 |
| 입에서 입으로 | 송연우 | 웹소설 | 10화 완결 |
| 악어 없음 | 장보리 | 웹소설 · 미스터리 | 10화 완결 |
| 지운 줄 | 박시현 | 웹소설 | 10화 완결 |
| 남은 한 번 | 남시우 | 미스터리 | 10화 완결 |
| 조각 모음 | 백도연 | 웹소설 · 미스터리 | 10화 완결 |
| 남는 바이트 | 정우진 | 게임 · 웹소설 | 10화 완결 |
| 식기 전에 | 차동건 | 웹소설 | 10화 완결 |
| 생존 확인 | 윤세진 | 미스터리 · SF | 10화 완결 |
| 별일 없으십니다 | 조해원 | 웹소설 · 미스터리 | 10화 완결 |
| 바람이 먼저 도착한 항구 | 권해솔 | 미스터리 · SF | 10화 완결 |
| 창고지기 | 문하람 | 게임 · 웹소설 | 10화 완결 |
| 복원사 | 류이안 | SF · 미스터리 | 10화 완결 |
| 서울 심연구조대 0번 출동반 | 강태준 | 현대판타지 · 게임 | 12화 연재 중 |
| 두 번째 사자 | 오새벽 | 웹소설 · 미스터리 | 10화 완결 |
| 두 삽 | 한서리 | 미스터리 | 10화 완결 |
| 라그랑주 L2의 등대지기 | 윤궤도 | SF · 미스터리 | 12화 완결 |
| 경성 증기기관차와 비변사 밀서 | 이도경 | 대체역사 · 미스터리 · 라이트노벨 | 10화 연재 중 |
| 자정의 벨벳 아틀리에 (19금) | 채린 | 로맨스 · 단편 | 10화 완결 |

</details>
