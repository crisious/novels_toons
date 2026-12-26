# Novels&Toons

**한국어** · [English](README.en.md) · [中文](README.zh-CN.md) · [日本語](README.ja.md)

**직접 쓰고 바로 연재하는 정적 AI 웹소설·웹툰 서재**

브라우저에 내장된 **집필실**에서 원고를 쓰고, **작가 스튜디오**에서 회차 관리·맞춤법 교정·AI 집필을 거쳐 버튼 한 번으로 연재하는 개인 웹소설·웹툰 플랫폼입니다. 별도 서버나 데이터베이스 없이 모든 화면이 정적 파일로 동작하며, 계정과 연재 데이터는 사용자의 브라우저에 안전하게 보관됩니다.

[사이트 열기](https://crisious.github.io/novels_toons/) · [집필에서 연재까지](#집필에서-연재까지) · [화면 구성](#화면-구성) · [로컬 빌드 및 시험](#로컬-빌드-및-시험)

![Novels&Toons 첫 화면. 상단 장르 필터와 대표 연재작 배너 카드들이 나란히 배치되어 있습니다.](docs/images/site-overview.png)

## 집필에서 연재까지

1. **집필실(`/writer/`)이나 스튜디오에서 원고를 집필합니다.** 회차와 작품 위키를 함께 관리하며 글을 쓰면 5초마다 브라우저 저장소에 자동 저장됩니다. 데스크톱 집필실의 프로젝트 내보내기 파일(`.json`)을 불러오거나, Markdown(`.md`·`.txt`) 원고를 집필실 JSON으로 변환해 바로 연재할 수도 있습니다.
2. **작가 스튜디오(`/studio/`)에서 회차와 표기를 점검합니다.** 작성한 원고의 회차 수, 글자 수, 집필 상태, 맞춤법 확인 지점을 한눈에 살피고 회차 쓰기·고치기·순서 바꾸기·내리기와 표지 등록(세로 2:3)을 수행합니다. AI와 함께 쓴 작품에는 ‘AI 협업’ 표시를 붙일 수 있습니다.
3. **AI 집필 에이전트로 회차 초안과 웹툰 콘티를 만듭니다.** Claude(Anthropic) 또는 OpenAI 호환 API(OpenAI·Ollama·LM Studio 등) 연결 시험을 거친 뒤, **기획 → 집필 → 퇴고 → 맞춤법 → 요약** 5단계로 회차 초안을 작성해 브라우저에 보관하고 바로 연재할 수 있습니다.
4. **연재하기와 업데이트로 즉시 공개합니다.** 작가용 주석 블록과 메모 회차는 자동으로 제외되고 구분선은 `* * *`로 정돈되어 첫 화면·작품 페이지·읽기 화면에 반영됩니다. 이미 올린 회차를 고쳐 **업데이트**해도 기존 조회수와 연재일은 그대로 유지됩니다.

### 내장 맞춤법 교정

자주 틀리는 한국어 표기와 띄어쓰기 60여 가지를 브라우저 안에서 규칙 기반으로 찾아 고칩니다. 원고 본문은 외부 서버로 전송되지 않으며, 문맥에 따라 뜻이 달라지는 표현은 임의로 바꾸지 않습니다.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### 웹툰 제작과 연재

예시 웹툰 3편(각 10화·50컷)은 콘티 JSON → 로컬 ComfyUI 컷 생성 → 한글 말풍선·해설 합성 순서로 만들었습니다. 작가 스튜디오의 **AI 집필 에이전트**가 이 콘티 파일을 대신 써 주고, 완성된 컷은 **웹툰 올리기**에서 한 회차씩 또는 회차 폴더째 연재할 수 있습니다. 올린 컷은 폭 720px로 줄여 브라우저(`IndexedDB`)에 보관되며, 첫 컷으로 표지가 자동 생성됩니다.

```sh
python scripts/gen_webtoon.py                   # 콘티(scripts/webtoons/*.json)에서 비어 있는 컷만 생성
python scripts/gen_webtoon.py --only cat-night  # 특정 작품만
python scripts/gen_webtoon.py --letter-only     # 그림은 두고 말풍선만 다시 합성
```

## 화면 구성

| 화면 | 경로 | 주요 기능 |
| --- | --- | --- |
| 첫 화면 | `/` | 실시간 인기 TOP 10, 장르별 추천 서가, 최근 읽던 작품 이어 읽기, 19금 작품 숨기기 필터, 키워드 검색, 다크 모드 전환 |
| 내 서재 | `/library/` | 최근 읽은 작품 이어 읽기(개별·전체 기록 지우기, 저장 동의 거부 시 안내), 즐겨찾기 목록·해제, 19금 작품 숨기기 필터 |
| 작품 상세 | `/novel/…`, `/work/?id=…` | 표지 배너, 줄거리, 회차 목록, 즐겨찾기, 이어 읽기, 19금 성인 콘텐츠 열람 확인 게이트 |
| 뷰어 | `/read/?n=…&e=…` | 소설은 나눔명조·프리텐다드 글꼴 전환과 글자 크기 조절, 웹툰은 세로로 이어지는 컷, 이전·다음 화 이동, 19금 열람 확인 보호 |
| 작가 스튜디오 | `/studio/` | 집필실 원고 연동, Markdown(`.md`·`.txt`) 원고 변환·연재, 새 웹소설 시작, 회차 관리(임시 초안 자동 보관·이탈 보호·웹툰 컷 설명 편집), 웹툰 올리기, 계정별 격리 AI 집필 에이전트(설정·API 키·초안 분리), 작품 제목·정보·표지·완결 수정, 집필실 서재·즐겨찾기·이어 읽기 포함 JSON 백업(v2)·복원, 정적 사이트 공개 출판 번들 내보내기 |
| 맞춤법 검사기 | `/spell/` | 붙여 넣은 원고의 표기·띄어쓰기 즉시 교정 |
| 집필실 | `/writer/` | 회차·설정 위키 통합 웹 집필 환경 |
| 계정 · 정책 | `/login/`, `/policy/` | 필명·비밀번호 확인·정책 동의를 거치는 계정 만들기, 로그인(소금값을 섞은 PBKDF2 저장), 비밀번호 바꾸기·계정 지우기, 계정별 작품 관리, 운영 정책 안내 및 열람 기록 동의 설정 |

## 로컬 빌드 및 시험

Node.js 20 이상(CI 기준 Node.js 22)에서 Next.js 16 정적 내보내기로 빌드합니다. `main` 브랜치에 푸시하면 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)이 자동으로 검증 후 GitHub Pages에 배포합니다.

```sh
npm install
npm run dev        # 로컬 개발 서버 실행
npm run lint       # ESLint 9 정적 검사
npm test           # Node 단위 테스트 실행 (tests/*.test.mjs)
npm run build      # out/ 폴더에 정적 사이트 생성 (flatten-rsc.mjs 포함)
npm run test:e2e   # 4개 핵심 E2E 테스트 일괄 실행 (out/ 기준)
npx serve out      # 로컬 정적 서버로 미리보기
```

GitHub Pages처럼 하위 경로에서 호스팅할 때는 `NEXT_PUBLIC_BASE_PATH`를 지정해 빌드합니다.

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### 공개 출판 번들 저장소 반영

작가 스튜디오(`/studio/`)에서 개별 또는 전체 연재작을 `novels-toons-publish-bundle.json`으로 내보낸 뒤, 저장소에서 아래 명령으로 정적 파일(`public/novels/`, `public/toons/`, `public/covers/`)과 시드 작품 메타(`src/lib/novels.js`, `src/lib/novels-episodes.json`, `src/lib/toons.json`)에 중복 없이 반영할 수 있습니다.

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # 스키마·무결성 사전 점검
npm run publish:import -- novels-toons-publish-bundle.json            # 정적 에셋 및 메타 실제 반영
```

작가 스튜디오 기능 시험은 headless Chrome(CDP)으로 macOS·Linux·Windows에서 동작하며, 가짜 AI 서버와 정적 서버를 시험 안에서 띄웠다가 닫습니다. 크롬 실행 파일 경로가 기본값과 다르면 `CHROME_PATH` 환경 변수로 지정할 수 있습니다.

```sh
npm run test:e2e                               # 아래 4개 E2E를 순서대로 실행
node scripts/e2e/studio-e2e.mjs local          # 로그인·연재·웹툰·AI 에이전트·백업 (out/ 폴더 기준)
node scripts/e2e/studio-manage-e2e.mjs         # 회차 관리·웹툰 컷 편집·그림 포함 백업
node scripts/e2e/account-e2e.mjs               # 계정 만들기·로그인·비밀번호 바꾸기·계정 지우기·계정별 작품
node scripts/e2e/md-import-e2e.mjs             # MD 원고 → 집필실 JSON 변환·바로 연재·다시 올려 업데이트·집필실로 보내기
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # 배포된 사이트
```

<details>
<summary>ComfyUI 표지 일괄 생성 및 코드 구조</summary>

예시 작품 표지는 로컬 ComfyUI(Z-Image Turbo)와 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 프롬프트로 생성합니다.

```sh
python scripts/gen_covers.py                       # 비어 있는 표지만 생성
python scripts/gen_covers.py --force               # 전체 표지 재생성
python scripts/gen_covers.py --only 3fc6 --force   # 특정 작품만 재생성
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/): Next.js App Router 페이지와 헤더·표지·검색·맞춤법·계정·회차 관리 UI 컴포넌트
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js): 집필실 원고 및 Markdown(`.md`·`.txt`) → 독자용 연재 회차 변환기
- [`src/lib/agent.js`](src/lib/agent.js): 기획→집필→퇴고→맞춤법→요약 AI 집필 에이전트와 웹툰 콘티 작성
- [`src/lib/imagestore.js`](src/lib/imagestore.js): 작가가 올린 웹툰 컷의 IndexedDB 저장소
- [`src/lib/account.js`](src/lib/account.js): 소금값(salt) 기반 PBKDF2 로컬 계정 인증·관리
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/): 콘티 → 컷 그림 → 말풍선 → 회차 폴더 제작 도구와 예시 콘티
- [`src/lib/spell.js`](src/lib/spell.js): 한국어 표기·띄어쓰기 규칙 교정 엔진
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js): 브라우저 `localStorage` 저장소·동의 상태 관리 및 기본 예시 작품 데이터
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/): 내장 웹 집필실, 작품 표지, 웹툰 컷 에셋
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs): 정적 호스팅 호환용 RSC 산출물 경로 보정 스크립트

</details>

## 참고 사항

- 작가 계정과 연재 작품은 **현재 브라우저에만** 저장됩니다. 동일 브라우저에서 여러 계정을 사용하더라도 연재 작품·AI 집필 설정(API 키)·AI 초안은 계정별로 격리되며, 다른 기기나 브라우저로 옮길 때는 집필실 서재·즐겨찾기·이어 읽기까지 담는 v2 **백업 파일 만들기 / 되살리기**를 사용하세요.
- JSON 백업 파일에는 브라우저(`IndexedDB`)에 저장된 웹툰 컷 이미지도 Base64 형식으로 함께 백업·복원됩니다. 다만 웹툰 컷은 브라우저 저장용으로 폭 720px 리사이즈 및 JPEG 압축이 적용되므로, 고해상도 원본 이미지는 별도로 보관하는 것을 권장합니다.
- AI 집필 에이전트는 사용자가 직접 API 키 또는 서버 주소를 입력해 실행할 때만 입력한 줄거리·회차 문맥을 사용자가 선택한 외부 LLM API로 직접 전송합니다.
- 첫 화면의 기본 예시 작품은 레이아웃 확인용 샘플이며, 스튜디오 설정에서 숨길 수 있습니다.
