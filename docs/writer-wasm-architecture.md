# 내장 WASM 집필실(`/writer/`) 아키텍처 및 탭 간 동기화 프로토콜

이 문서는 Novels&Toons에 정적 자산으로 내장된 웹 집필실(`/writer/`)의 구조, 브라우저 저장소(`novel_like_library`) 데이터 스키마, 그리고 작가 스튜디오(`/studio/`)와의 동시 저장 충돌 방지 프로토콜을 설명합니다.

## 1. WASM 집필실 구조

집필실은 별도 백엔드 없이 브라우저 안에서 실행되는 Rust + `eframe`/`egui` 기반 WebAssembly 앱으로, `public/writer/` 아래에 정적 파일로 배치됩니다.

```text
public/writer/
├── index.html               # HTML 셸 + 탭 간 동기화·쓰기 가드 JS 브리지
└── pkg/
    ├── novel_like.js        # wasm-bindgen 생성 JS 글루 코드
    └── novel_like_bg.wasm   # 컴파일된 Rust/eframe 집필실 바이너리 (직접 수정 금지)
```

### 동작 특성
- 집필실 앱이 부팅되면 `window.localStorage.getItem("novel_like_library")`로 서재 전체를 메모리로 로드합니다.
- 편집 중 약 5초 주기로 `window.localStorage.setItem("novel_like_library", ...)`를 호출해 서재 전체 JSON을 자동 저장합니다.
- `novel_like_bg.wasm`은 외부 저장소 이벤트를 구독하지 않으므로, 동일 브라우저의 다른 탭(예: 작가 스튜디오)에서 `novel_like_library`를 수정한 직후 열려 있던 `/writer/` 탭이 자동 저장을 수행하면 구버전 메모리 상태로 최신 서재를 덮어쓸 위험이 있습니다.
- 이 문제를 WASM 바이너리를 재컴파일하거나 변조하지 않고 해결하기 위해 `public/writer/index.html`의 JS 브리지와 `src/lib/writer-sync.mjs`가 협력해 쓰기 가드와 충돌 알림을 제공합니다.

## 2. `novel_like_library` 데이터 스키마

`localStorage["novel_like_library"]`는 JSON 문자열로 저장되며 최상위 구조는 다음과 같습니다.

```json
{
  "novels": [
    {
      "id": 1001,
      "title": "작품 제목",
      "description": "작품 소개",
      "cover_hue": 2,
      "episodes": [
        {
          "id": 1002,
          "title": "1화 시작",
          "kind": "Normal",
          "status": "Completed",
          "description": "",
          "blocks": [
            { "id": 1003, "kind": "Describe", "text": "본문 문단" },
            { "id": 1004, "kind": "Comment", "text": "작가용 숨김 주석" },
            { "id": 1005, "kind": "Divider", "text": "" }
          ],
          "author_comment": "작가의 말",
          "memo": "",
          "manual_line_break": false,
          "collapsed": false
        }
      ],
      "wiki": [
        {
          "id": 1006,
          "title": "하윤",
          "category": "인물",
          "content": "심야 편의점 야간 알바생. 덤벙대지만 정이 많다.",
          "tags": ["주인공"]
        }
      ]
    }
  ],
  "next_id": 1007,
  "local_memo": "",
  "phrases": []
}
```

| 필드 | 설명 |
| --- | --- |
| `novels[]` | 서재의 작품 배열. 스튜디오는 `src/lib/manuscript.js`로 연재 작품으로 변환하고, `src/lib/agent.js`는 각 작품의 `wiki` 항목을 AI 집필 컨텍스트(`[작품 설정·위키]`)로 자동 주입합니다. |
| `episodes[].kind` | `Normal`, `Prologue`, `Epilogue`, `Special`, `Memo`, `Short`, `Group` |
| `episodes[].status` | `Planned`, `InProgress`, `Revision`, `Completed` |
| `blocks[].kind` | `Describe`(본문), `Comment`(독자 비노출 주석), `Divider`(장면 구분선 `* * *`) |
| `wiki[]` | 작품별 인물·세계관·아이템 설정 항목. 스튜디오의 AI 집필 에이전트와 연동됩니다. |
| `next_id` | 신규 작품·회차·블록·위키 생성 시 중복을 막기 위한 단조 증가 정수 ID 카운터 |

## 3. 탭 간 동기화 및 충돌 방지 프로토콜

공용 모듈 [`src/lib/writer-sync.mjs`](../src/lib/writer-sync.mjs)와 [`public/writer/index.html`](../public/writer/index.html)이 아래 3가지 메커니즘을 함께 사용합니다.

### 3-1. 채널 및 저장소 키
- **`BroadcastChannel("mn_writer_sync")`**:
  - 메시지 형식: `{ type: "library-updated", source: "studio" | "writer", tabId: string, reason: string, updatedAt: number }`
  - 스튜디오(`addToWriterLibrary`, v2 백업 복원) 또는 집필실이 `novel_like_library`를 갱신하면 즉시 브로드캐스트합니다.
- **`window` `storage` 이벤트**:
  - `BroadcastChannel`을 지원하지 않거나 백그라운드 탭 지연이 발생한 경우에도 `event.key === "novel_like_library"` 변화로 외부 변경을 감지합니다.
- **열린 집필실 탭 하트비트 (`localStorage["mn_writer_lock"]`)**:
  - 형식: `{ "tabs": { "<tabId>": { "updatedAt": 1735200000000, "page": "writer" } } }`
  - `/writer/` 탭은 4초(`WRITER_HEARTBEAT_MS`)마다 하트비트를 갱신하고, `pagehide`/`beforeunload` 시 자신의 엔트리를 정리합니다.
  - 12초(`WRITER_LOCK_TTL_MS`) 이상 갱신되지 않은 엔트리는 만료로 간주해 자동 정리합니다.
  - 작가 스튜디오(`/studio/`)는 `isWriterTabOpen()`으로 열려 있는 집필실 탭을 감지해 안내 배너를 표시합니다.

### 3-2. 쓰기 가드 상태 전이 (`/writer/index.html`)

1. **초기화**: `/writer/index.html`은 WASM 로드 전에 `lastKnownRaw = localStorage.getItem("novel_like_library")`를 기록하고 `Storage.prototype.setItem`을 래핑합니다.
2. **정상 저장**: 다른 탭 변경이 없으면 WASM의 `setItem("novel_like_library", next)`는 정상 기록되고 `lastKnownRaw`가 갱신되며, `mn_writer_sync` 채널로 스튜디오에 변경을 알립니다.
3. **외부 변경 감지**:
   - 다른 탭에서 `mn_writer_sync` 메시지가 오거나 `storage` 이벤트가 도착하면 `stale = true`로 전환하고 상단 알림 배너(`"다른 탭에서 서재가 변경되었습니다 — 새로고침하여 최신 서재 불러오기"`)를 표시합니다.
   - 이벤트가 도착하기 전에 WASM 자동 저장이 먼저 실행되더라도, 쓰기 직전 `localStorage.getItem("novel_like_library") !== lastKnownRaw` 불일치를 감지해 즉시 `stale = true`로 전환하고 쓰기를 차단합니다.
4. **복구 선택**:
   - **새로고침하여 불러오기**: 페이지를 새로고침해 최신 `novel_like_library`를 WASM 메모리로 다시 로드합니다.
   - **이 탭 내용 유지**: 사용자가 의도적으로 현재 탭 내용을 우선 적용하려 할 때만 가드를 해제(`allowOverride = true`)합니다.
