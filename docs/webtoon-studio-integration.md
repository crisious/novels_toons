# 웹툰 스튜디오 기능 이식 참고 문서 (3단계 계획)

원격 브랜치 `origin/craft-anything/webtoon-studio` (커밋 `b09e0b2`)는 10화 웹툰 제작과 예약 연재 흐름을 빠르게 검증한 독립형 프로토타입입니다. 이 브랜치는 `main`과 공통 조상이 없는 orphan 브랜치이므로 직접 병합하지 않고 참고용으로 원격에 보존하며, 검증된 기능만 선별해 3단계에서 `main`의 작가 스튜디오(`/studio/`)로 흡수합니다.

## 프로토타입(`craft-anything/webtoon-studio`) 구성 요약

- **앱 구조**: Pages Router(`pages/`) + 커스텀 정적 빌드 폴백(`build.mjs`), 단일 스타일시트(`src/site.css`), `localStorage`의 `ink:*` 네임스페이스 사용
- **핵심 모듈**:
  - `src/story.mjs`: 장르별 10화 스토리 골격(`compose`), 파이프(`|`) 구분 10줄 대본 파싱, 한국어 위키백과 검색(`research`)
  - `src/Workshop.jsx`: 10화 웹툰 초안 생성 폼, 소재 조사 패널, 회차·컷 단위 편집기(`Editor`), 원고 JSON 불러오기/저장
  - `src/catalog.mjs`: 초안과 공개본 분리(`releaseBook`), 현재 시각 기준 공개 회차 필터링(`visible`)
  - `src/Art.jsx` · `src/BookFile.jsx`: 프로토타입용 내장 SVG 장면 렌더러 및 단일 HTML 만화 내보내기
  - `tests/serial.test.mjs`: `node:test` 기반 10화 생성·대본 덮어쓰기·예약 공개·위키 검색 단위 테스트

## 3단계에서 `main` 스튜디오로 흡수할 핵심 요소

### 1. 위키백과 소재 조사 (`src/story.mjs` → `research`)
- 한국어 위키백과 MediaWiki API(`ko.wikipedia.org/w/api.php`)로 검색어를 조회(`credentials: "omit"`, 검색어 미입력 시 소재 앞 80자 사용)해 도입부 요약(`extracts`)과 원문 URL을 가져옵니다.
- 사용자가 결과를 확인하고 선택한 항목만 조사 노트와 출처 목록에 추가하며, 오프라인이거나 검색이 실패할 때도 직접 입력으로 이어갈 수 있는 폴백 UX를 유지합니다.
- `main` 적용 시 `src/app/policy/`의 외부 통신 안내에도 선택적 위키백과 조회 사실을 함께 반영합니다.

### 2. 10화 콘티 표 편집 (`src/story.mjs` + `src/Workshop.jsx`)
- 소재·장르·주요 인물·결말 입력 또는 10줄 파이프(`|`) 구분 대본/JSON 업로드를 통해 10화(회당 2~12컷) 구조의 콘티 초안을 생성·편집하는 워크플로를 흡수합니다.
- 회차 탭 이동, 컷별 장면·구도·표정·말풍선/해설 구분 편집, 미리보기 전환을 기존 `main`의 `AgentPanel`(웹툰 콘티 JSON 생성) 및 `ToonUpload`/`EpisodeManager`와 자연스럽게 연결합니다.
- 프로토타입의 내장 SVG 캐릭터 렌더러(`src/Art.jsx`) 대신 `main`의 콘티 JSON(`scripts/webtoons/*.json`) 및 실제 컷 이미지 업로드(`IndexedDB`) 파이프라인과 호환되도록 데이터 스키마를 맞춥니다.

### 3. 예약 연재 메타데이터 (`src/catalog.mjs` → `releaseBook`, `visible`)
- 작업 중인 초안과 독자에게 노출되는 공개 스냅샷(`release`)을 분리해, 편집 중인 미완성 내용이 재연재 전까지 공개본을 덮어쓰지 않도록 설계합니다.
- 회차별 공개 예정 시각(`at`, epoch ms) 메타데이터를 도입해 일괄 공개(`intervalDays = 0`)와 순차 예약 연재(24시간 또는 7일 간격)를 지원합니다.
- 첫 화면·작품 상세·뷰어에서는 `ep.at <= now` 조건으로 공개 회차만 노출하고, 연재 중지 시 예약을 취소하되 초안은 스튜디오에 안전하게 보관합니다.

## 이식 시 유의사항

- `main`의 Next.js App Router(`src/app/`), `mn_*` 저장소 키(`src/lib/store.js`), PBKDF2 계정 소유권(`owner`), IndexedDB 웹툰 이미지 저장소(`src/lib/imagestore.js`)를 단일 기준으로 유지합니다.
- 프로토타입의 `build.mjs`, `pages/`, `ink:*` 키, 샘플 카탈로그(`src/ids.json`)는 가져오지 않고 순수 로직과 UX 패턴만 재구현해 단위 테스트(`node --test`)와 E2E 테스트로 검증합니다.
