# Novels&Toons

[한국어](README.md) · **English** · [中文](README.zh-CN.md) · [日本語](README.ja.md)

**A Static AI Web-Novel & Webtoon Library for Writing and Instant Publishing**

A personal web-novel and webtoon platform where you draft manuscripts in the built-in browser **Writing Room**, manage episodes, polish spelling, or collaborate with an AI writing agent in the **Author Studio**, and publish in a single click. Every page runs as static files with no backend server or database required—accounts and published works stay safely stored in your browser.

[Open Site](https://crisious.github.io/novels_toons/) · [From Writing to Publishing](#from-writing-to-publishing) · [Screens & Routes](#screens-and-routes) · [Local Build & Testing](#local-build-and-testing)

![Novels&Toons home screen displaying top genre filters and featured series banner cards side by side.](docs/images/site-overview.png)

## From Writing to Publishing

1. **Draft manuscripts in the Writing Room (`/writer/`) or directly in Studio.** Manage chapters alongside a story wiki while your draft auto-saves to browser storage every 5 seconds. You can drag and drop desktop project exports (`.json`), or convert Markdown (`.md` / `.txt`) manuscripts into Writing Room JSON and publish immediately.
2. **Manage episodes and polish drafts in the Author Studio (`/studio/`).** Review episode counts, character counts, drafting status, and spelling suggestions at a glance; create, edit, reorder, or unpublish episodes; and upload cover art cropped to a 2:3 vertical ratio. Works co-authored with AI can carry an "AI Co-authored" badge.
3. **Draft chapters and webtoon storyboards with the AI Writing Agent.** Connect to Claude (Anthropic), Google Gemini, or any OpenAI-compatible endpoint (OpenAI, Ollama, LM Studio, etc.) using quick-select chips or custom model names, then run the 5-stage pipeline (**Plan → Draft → Revise → Spellcheck → Summarize**) with live SSE streaming previews (with automatic JSON fallback) and automatic Writing Room wiki context injection.
4. **Publish immediately or schedule releases.** Author comment blocks and memo episodes are stripped and dividers normalized to `* * *`. Episodes support optional scheduled release timestamps (`publishAt`: immediate, 24-hour, or 7-day intervals), keeping future episodes hidden from reader pages while editable and instantly publishable in Studio.

### Built-in Korean Spell Checker

Detects and fixes 60+ common Korean spelling and spacing mistakes using in-browser rule-based checks, including exception dictionaries and context guards preventing false positives on compound nouns (`물때`, `밀물때`, `썰물때`, `제때`, `한때`, etc.) and `구지` boundaries. Manuscript text is never sent to an external server.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### Webtoon Creation & Publishing

In the **Webtoon Storyboard Studio**, authors can research topics via Korean Wikipedia, generate AI storyboards, import pipe-delimited (`|`) scripts or `scripts/webtoons/*.json`, edit up to 10 episodes (2–12 panels each), and synthesize `720×960` JPEG panels with Korean speech bubbles and narration directly on browser Canvas for one-click immediate or scheduled publishing. The local ComfyUI script (`scripts/gen_webtoon.py`) supports `WEBTOON_FONT` and auto-detects macOS, Linux, and Windows Korean fonts.

```sh
python scripts/gen_webtoon.py                   # Generate missing panels from scripts/webtoons/*.json
python scripts/gen_webtoon.py --only goblin-laundry  # Only one series
python scripts/gen_webtoon.py --letter-only     # Re-render speech bubbles/narration only
```

## Screens and Routes

| Screen | Route | Key Features |
| --- | --- | --- |
| Home | `/` | Editor-picked works, your most-read works in this browser, full genre filters (including Mystery, Light Novel, Game, Sports, Alternate History, Shorts), quick resume reading strip, 19+ hide filter, global search shortcuts (`⌘K`/`Ctrl+K`, `/`) with synopsis snippets and arrow-key navigation, dark mode toggle |
| My Library | `/library/` | Continue reading history (single/all clear, consent-declined notice with `/policy/` link), favorites shelf & removal, 19+ hide filter |
| Series Detail | `/novel/…`, `/work/?id=…` | Cover banner, synopsis, episode list, favorites, resume reading, 19+ adult verification gate, per-work OpenGraph/Twitter/canonical SEO metadata |
| Reader | `/read/?n=…&e=…` | Top reading progress bar, per-episode scroll position save & restore, `←`/`→` keyboard episode navigation, slide-over episode TOC drawer (`Esc` to close), font/size/line-height/width/theme (Default/Sepia/Calm Night) customization, per-session view deduplication, vertical webtoon panels, 19+ verification gate |
| Author Studio | `/studio/` | Writing Room sync (with open-tab detection), Markdown (`.md` / `.txt`) import, direct new web-novel creation, episode management (auto-saved drafts, unsaved-leave guard, scheduled release & instant publish toggle, panel alt text), webtoon upload, **Webtoon Storyboard Studio** (Wikipedia research, multi-episode table editor, Canvas bubble compositor & one-click publish), account-isolated AI Writing Agent (SSE streaming preview, Writing Room wiki injection, Claude/Gemini/OpenAI-compatible with custom model input), v2 JSON backup, publish bundle export |
| Spell Checker | `/spell/` | Instant spelling and spacing correction with compound-noun and boundary false-positive guards |
| Writing Room | `/writer/` | Integrated web writing workspace with progressive 15MB WASM loading overlay and cross-tab overwrite guard (`BroadcastChannel`, `storage`, heartbeat lock; see [`docs/writer-wasm-architecture.md`](docs/writer-wasm-architecture.md)) |
| Account · Policy · SEO | `/login/`, `/policy/`, `/robots.txt`, `/sitemap.xml` | Local account sign-up (pen name, password confirmation, policy agreement), salted PBKDF2 login, password change & account deletion, per-account work ownership, operating policy & reading-history consent controls, static `robots.txt` & `sitemap.xml`, single-`<h1>` accessibility structure |

## Local Build and Testing

Built as a Next.js 16 static export on Node.js 20+ (Node.js 22 in CI). Pushing to `main` runs checks and automatically deploys to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

```sh
npm install
npm run dev        # Start local development server
npm run lint       # Run ESLint 9 checks
npm test           # Run Node unit tests (tests/*.test.mjs)
npm run build      # Generate static site in out/ (includes flatten-rsc.mjs)
npm run test:e2e   # Run all 7 core E2E suites against out/
npx serve out      # Preview locally on a static server
```

When hosting under a subpath such as GitHub Pages, pass `NEXT_PUBLIC_BASE_PATH` at build time:

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### Importing Public Publish Bundles

Export individual or all published works from the Author Studio (`/studio/`) as `novels-toons-publish-bundle.json`, then validate and import them into static assets (`public/novels/`, `public/toons/`, `public/covers/`) and official series metadata (`src/lib/novels.js`, `src/lib/novels-episodes.json`, `src/lib/toons.json`) without duplicates:

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # Validate schema and preview writes
npm run publish:import -- novels-toons-publish-bundle.json            # Apply static files and metadata
```

### Official Catalog Validation

Checks every work's metadata and episode numbering, novel length, duplicate paragraphs and leftover AI report phrases, webtoon panels and alt text, and cover files.

```sh
npm run validate:catalog                            # Strict (missing text or art fails)
npm run validate:catalog -- --allow-pending-assets  # In production: missing files are only counted as pending
npm run sync:novels                                 # Rebuild the episode list (title, summary, length) from novel bodies (-- --check: preview)
```

To release a work in preparation, set its `published` value to `true` in [`src/lib/catalog.json`](src/lib/catalog.json); it then appears on the home screen, search, detail pages and sitemap together. For unpublished works only the data and storyboards are checked, and missing art is a warning.

End-to-end tests run via headless Chrome (CDP) across macOS, Linux, and Windows, starting and closing local static and mock AI servers automatically. Set `CHROME_PATH` if your Chrome/Chromium binary is in a custom location.

```sh
npm run test:e2e                               # Run all 7 E2E suites sequentially
node scripts/e2e/studio-e2e.mjs local          # Login, publishing, webtoon upload, AI agent, backup (using out/)
node scripts/e2e/studio-manage-e2e.mjs         # Episode management, webtoon panel editing, image-inclusive backup
node scripts/e2e/account-e2e.mjs               # Sign-up, PBKDF2 login, password change, deletion, per-account works
node scripts/e2e/md-import-e2e.mjs             # Markdown import to Writing Room JSON, publish, update, send to Writing Room
node scripts/e2e/phase2-e2e.mjs                # Phase 2 suite (title editing, alt preservation, isolation, publish bundle, library, 19+ gate)
node scripts/e2e/phase3-e2e.mjs                # Phase 3 suite (Canvas storyboard publish, scheduled release, AI SSE/wiki, writer tab sync)
node scripts/e2e/phase4-e2e.mjs                # Phase 4 suite (reader progress/TOC/themes/arrows/session views, search shortcuts/synopsis, SEO, single h1)
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # Against live site
```

<details>
<summary>ComfyUI Batch Cover Generation & Code Structure</summary>

Official series covers are generated with local ComfyUI (Z-Image Turbo) and prompts in [`scripts/cover-prompts.json`](scripts/cover-prompts.json).

```sh
python scripts/gen_covers.py                       # Generate missing covers only
python scripts/gen_covers.py --force               # Regenerate all covers
python scripts/gen_covers.py --only archive-of-ash-crown --force   # Regenerate a specific title
```

The novel covers currently online are temporary symbol covers rendered with headless Chrome (`npm run covers:temp`). To swap one, replace the file under the same name, then run `npm run covers:temp -- --og-only` to refresh the link preview images (`public/og/`).

- [`src/app/`](src/app/) · [`src/components/`](src/components/): Next.js App Router pages and header, cover, search, spell-check, account, and episode-management UI components
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js): Converters from Writing Room and Markdown (`.md` / `.txt`) manuscripts to reader-ready episodes
- [`src/lib/agent.js`](src/lib/agent.js): 5-stage AI Writing Agent (Plan → Draft → Revise → Spellcheck → Summarize) and webtoon storyboard generator
- [`src/lib/imagestore.js`](src/lib/imagestore.js): Browser `IndexedDB` image store for author-uploaded webtoon panels
- [`src/lib/account.js`](src/lib/account.js): Salted PBKDF2 local account authentication and management
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/): Storyboard → panel art → lettering → episode folder pipeline and storyboards/specs for 4 webtoons (1 published 50-ep series + 3 upcoming 30-ep series)
- [`src/lib/spell.js`](src/lib/spell.js): Rule-based Korean spelling and spacing correction engine
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js): Browser `localStorage` persistence, consent state helpers, and the official series catalog ([`catalog.json`](src/lib/catalog.json))
- [`docs/bibles/`](docs/bibles/): Story bibles for the 48 official web novels (voices, forms of address, world rules, per-episode plots), totaling 52 works alongside the 4 webtoon storyboards/specs
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/): Embedded web Writing Room, series covers, and webtoon panel assets
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs): Path-flattening script for static hosting RSC compatibility

</details>

## Notes

- Author accounts and serialized works are stored **only in your current browser**. Works, AI settings (including API keys), and AI drafts are isolated per account even when sharing a browser. Use the v2 **Export / Restore Backup** (which also includes Writing Room drafts/wiki, favorites, and reading history) when moving devices.
- JSON backup files also back up and restore author-uploaded webtoon panel images from `IndexedDB` as Base64 data URLs. Because panels are resized to 720px width and JPEG-compressed for browser storage, keep your high-resolution original artwork separately.
- The AI Writing Agent sends entered synopsis and episode context directly to your chosen external LLM API only when you explicitly configure an API key or server URL and run it.
- The home screen features original official series planned for this site (49 published works: 48 web novels with 490 episodes + 1 webtoon *The Last Clockmaker of the Glass Tower* with 50 episodes = 540 total episodes). Out of 52 total works (48 novel story bibles + 4 webtoon storyboards/specs), 3 upcoming webtoons remain unpublished until their artwork is ready. View counts only cover reads in this browser and stay hidden at zero. Recommended works follow the order in `src/lib/catalog.json`, not a ranking. You can turn off **공식 연재작 함께 표시** (Show official series) in Studio settings to see only your own works.

<details>
<summary>Published Official Works (49 series: 48 web novels / 490 ep + 1 webtoon / 50 ep = 540 total episodes)</summary>

| Title | Author | Genres | Episodes |
| --- | --- | --- | --- |
| Green Before Ten (열 시 전에 초록불) | Pyeon Seoyoon | Web Novel · Mystery | 10 ep (Completed) |
| The Spine (책등) | Seo Jidam | Mystery | 10 ep (Completed) |
| The Last Clockmaker of the Glass Tower (유리탑의 마지막 시계공, Webtoon) | Yoon Siwol | Fantasy · Mystery · Romance | 50 ep (Completed) |
| The Last Confirmation (마지막 클릭) | Moon Gaon | Web Novel | 10 ep (Completed) |
| The Headgate (물꼬) | Tak Jiyoo | Mystery · Sci-Fi | 10 ep (Completed) |
| Archive of the Ash Crown (잿빛 왕관의 기록관) | Seo Yunha | Fantasy · Mystery | 12 ep (Ongoing) |
| Background (뒷모습) | Jo Seowan | Web Novel | 10 ep (Completed) |
| No Master (원본 없음) | Ha Seungyeon | Mystery · Sci-Fi | 10 ep (Completed) |
| Breath (숨소리) | Han Yudam | Web Novel · Mystery | 10 ep (Completed) |
| The Sentence Outside (밖으로 나간 문장) | Choi Seunga | Mystery | 10 ep (Completed) |
| The Collar (옷깃) | Kwon Yuha | Web Novel | 10 ep (Completed) |
| One Line (한 줄) | Yoon Hamin | Game · Web Novel | 10 ep (Completed) |
| Handmark (손자국) | Lim Sohyeon | Mystery | 10 ep (Completed) |
| Normal Range (정상 범위) | Jeong Haedam | Mystery · Sci-Fi | 10 ep (Completed) |
| Before Installation (설치 전) | Seol Arin | Web Novel | 10 ep (Completed) |
| Gamjajeok (감자적) | Kang Naru | Web Novel · Mystery | 10 ep (Completed) |
| The Tea House at Mount Zhongnan (종남산 끝자락의 찻집 주인) | Mukhyangjae | Martial Arts · Fantasy | 12 ep (Completed) |
| Permit on the Arm (멈춘 팔의 허가증) | Tae Yoonseong | Mystery · Sci-Fi | 10 ep (Completed) |
| The Other 24 (나머지 24) | Do Hajun | Web Novel · Mystery | 10 ep (Completed) |
| Retouch (수정) | Yeon Seojin | Web Novel | 10 ep (Completed) |
| The Fold (개키는 손) | Eom Dajeong | Web Novel · Sci-Fi | 10 ep (Completed) |
| The Discarded Duchess's Ledger (폐기된 공작부인의 회계장부) | Claire Han | Romance Fantasy · Romance | 12 ep (Ongoing) |
| Off (오프) | Bae Eunsol | Web Novel | 10 ep (Completed) |
| Marks (눈금) | Ha Jinwoo | Web Novel | 10 ep (Completed) |
| To No One (혼잣말) | Yoo Chaewon | Mystery | 10 ep (Completed) |
| Not Leaving (가지 않는다) | Min Seoha | Game · Fantasy | 10 ep (Completed) |
| A Day Without Guests (손 없는 날) | Goo Taeyoon | Web Novel · Mystery | 10 ep (Completed) |
| Blue Letters Are Guesses (파란 글자는 추정) | Noh Yujin | Mystery · Sci-Fi | 10 ep (Completed) |
| Brine (절임) | Shin Sodam | Web Novel | 10 ep (Completed) |
| The Click (딸깍) | Yoon Daon | Web Novel · Mystery | 10 ep (Completed) |
| Lot Seven (7번) | Jin Taeha | Mystery · Sci-Fi | 10 ep (Completed) |
| By Mouth (입에서 입으로) | Song Yeonwoo | Web Novel | 10 ep (Completed) |
| No Crocodile (악어 없음) | Jang Bori | Web Novel · Mystery | 10 ep (Completed) |
| Struck Through (지운 줄) | Park Sihyeon | Web Novel | 10 ep (Completed) |
| One Left (남은 한 번) | Nam Siwoo | Mystery | 10 ep (Completed) |
| The Pieces (조각 모음) | Baek Doyeon | Web Novel · Mystery | 10 ep (Completed) |
| Leftover Bytes (남는 바이트) | Jeong Woojin | Game · Web Novel | 10 ep (Completed) |
| While It's Warm (식기 전에) | Cha Donggeon | Web Novel | 10 ep (Completed) |
| Proof of Life (생존 확인) | Yoon Sejin | Mystery · Sci-Fi | 10 ep (Completed) |
| All Is Well (별일 없으십니다) | Jo Haewon | Web Novel · Mystery | 10 ep (Completed) |
| The Harbor Where the Wind Arrived First (바람이 먼저 도착한 항구) | Kwon Haesol | Mystery · Sci-Fi | 10 ep (Completed) |
| The Keeper (창고지기) | Moon Haram | Game · Web Novel | 10 ep (Completed) |
| The Restorer (복원사) | Ryu Ian | Sci-Fi · Mystery | 10 ep (Completed) |
| Seoul Abyss Dispatch Unit 0 (서울 심연구조대 0번 출동반) | Kang Taejun | Urban Fantasy · Game | 12 ep (Ongoing) |
| The Second Lion (두 번째 사자) | Oh Saebyeok | Web Novel · Mystery | 10 ep (Completed) |
| Two Shovels (두 삽) | Han Seori | Mystery | 10 ep (Completed) |
| The Lighthouse Keeper of Lagrange L2 (라그랑주 L2의 등대지기) | Yoon Gwedo | Sci-Fi · Mystery | 12 ep (Completed) |
| Gyeongseong Steam Locomotive & Secret Dispatch (경성 증기기관차와 비변사 밀서) | Lee Dogyeong | Alternate History · Mystery · Light Novel | 10 ep (Ongoing) |
| Midnight Velvet Atelier (자정의 벨벳 아틀리에, 19+) | Chaerin | Romance · Short Stories | 10 ep (Completed) |

</details>
