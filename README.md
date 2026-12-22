# Novels&Toons

**한국어** · [English](README.en.md) · [中文](README.zh-CN.md) · [日本語](README.ja.md)

**직접 쓰고 바로 연재하는 정적 AI 웹소설·웹툰 서재**

브라우저에 내장된 **집필실**에서 원고를 쓰고, **작가 스튜디오**에서 맞춤법을 다듬어 버튼 한 번으로 연재하는 개인 웹소설·웹툰 플랫폼입니다. 별도 서버나 데이터베이스 없이 모든 화면이 정적 파일로 동작하며, 계정과 연재 데이터는 사용자의 브라우저에 안전하게 보관됩니다.

[사이트 열기](https://crisious.github.io/novels_toons/) · [집필에서 연재까지](#집필에서-연재까지) · [화면 구성](#화면-구성) · [로컬 빌드 및 표지 생성](#로컬-빌드-및-표지-생성)

![Novels&Toons 첫 화면. 상단 장르 필터와 대표 연재작 배너 카드들이 나란히 배치되어 있습니다.](docs/images/site-overview.png)

## 집필에서 연재까지

1. **집필실(`/writer/`)에서 원고를 집필합니다.** 회차와 작품 위키를 함께 관리하며 글을 쓰면 5초마다 브라우저 저장소에 자동 저장됩니다. 데스크톱 집필실의 프로젝트 내보내기 파일(`.json`)을 끌어다 놓아 불러올 수도 있습니다.
2. **작가 스튜디오(`/studio/`)에서 회차와 표기를 점검합니다.** 작성한 원고의 회차 수, 글자 수, 집필 상태, 맞춤법 확인 지점을 한눈에 살피고 표지 이미지를 세로 2:3 비율로 맞춰 등록합니다. AI와 함께 쓴 작품에는 ‘AI 협업’ 표시를 붙일 수 있습니다.
3. **연재하기와 업데이트로 즉시 공개합니다.** 작가용 주석 블록과 메모 회차는 자동으로 제외되고 구분선은 `* * *`로 정돈되어 첫 화면·작품 페이지·읽기 화면에 반영됩니다. 이미 올린 회차를 고쳐 **업데이트**해도 기존 조회수와 연재일은 그대로 유지됩니다.

### 내장 맞춤법 교정

자주 틀리는 한국어 표기와 띄어쓰기 60여 가지를 브라우저 안에서 규칙 기반으로 찾아 고칩니다. 원고 본문은 외부 서버로 전송되지 않으며, 문맥에 따라 뜻이 달라지는 표현은 임의로 바꾸지 않습니다.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

## 화면 구성

| 화면 | 경로 | 주요 기능 |
| --- | --- | --- |
| 첫 화면 | `/` | 실시간 인기 TOP 10, 장르별 추천 서가, 키워드 검색, 다크 모드 전환 |
| 작품 상세 | `/novel/…`, `/work/?id=…` | 표지 배너, 줄거리, 회차 목록, 즐겨찾기, 이어 읽기 |
| 뷰어 | `/read/?n=…&e=…` | 나눔명조·프리텐다드 글꼴 전환, 글자 크기 조절, 이전·다음 회차 이동 |
| 작가 스튜디오 | `/studio/` | 집필실 원고 연동, 연재·업데이트, 작품 정보·표지 편집, JSON 백업·복원 |
| 맞춤법 검사기 | `/spell/` | 붙여 넣은 원고의 표기·띄어쓰기 즉시 교정 |
| 집필실 | `/writer/` | 회차·설정 위키 통합 웹 집필 환경 |
| 계정 · 정책 | `/login/`, `/policy/` | 로컬 작가 계정 전환 및 운영 정책 안내 |

## 로컬 빌드 및 표지 생성

Node.js 20 이상에서 Next.js 16 정적 내보내기로 빌드합니다. `main` 브랜치에 푸시하면 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)이 자동으로 GitHub Pages에 배포합니다.

```sh
npm install
npm run build      # out/ 폴더에 정적 사이트 생성 (flatten-rsc.mjs 포함)
npx serve out      # 로컬 정적 서버로 미리보기
```

GitHub Pages처럼 하위 경로에서 호스팅할 때는 `NEXT_PUBLIC_BASE_PATH`를 지정해 빌드합니다.

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

<details>
<summary>ComfyUI 표지 일괄 생성 및 코드 구조</summary>

예시 작품 표지는 로컬 ComfyUI(Z-Image Turbo)와 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 프롬프트로 생성합니다.

```sh
python scripts/gen_covers.py                       # 비어 있는 표지만 생성
python scripts/gen_covers.py --force               # 전체 표지 재생성
python scripts/gen_covers.py --only 3fc6 --force   # 특정 작품만 재생성
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/): Next.js App Router 페이지와 헤더·표지·검색·맞춤법 UI 컴포넌트
- [`src/lib/manuscript.js`](src/lib/manuscript.js): 집필실 원고 → 독자용 연재 회차 변환기
- [`src/lib/spell.js`](src/lib/spell.js): 한국어 표기·띄어쓰기 규칙 교정 엔진
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js): 브라우저 `localStorage` 저장소 및 기본 예시 작품 데이터
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/): 내장 웹 집필실 및 작품 표지 에셋
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs): 정적 호스팅 호환용 RSC 산출물 경로 보정 스크립트

</details>

## 참고 사항

- 작가 계정과 연재 작품은 **현재 브라우저에만** 저장됩니다. 다른 기기나 브라우저로 옮길 때는 작가 스튜디오의 **백업 파일 만들기 / 되살리기**를 사용하세요.
- 첫 화면의 기본 예시 작품은 레이아웃 확인용 샘플이며, 스튜디오 설정에서 숨길 수 있습니다.
