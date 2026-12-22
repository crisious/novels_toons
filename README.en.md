# Novels&Toons

[한국어](README.md) · **English** · [中文](README.zh-CN.md) · [日本語](README.ja.md)

**A Static AI Web-Novel & Webtoon Library for Writing and Instant Publishing**

A personal web-novel and webtoon platform where you draft manuscripts in the built-in browser **Writing Room**, polish spelling in the **Author Studio**, and publish in a single click. Every page runs as static files with no backend server or database required—accounts and published works stay safely stored in your browser.

[Open Site](https://crisious.github.io/novels_toons/) · [From Writing to Publishing](#from-writing-to-publishing) · [Screens & Routes](#screens-and-routes) · [Local Build & Cover Generation](#local-build-and-cover-generation)

![Novels&Toons home screen displaying top genre filters and featured series banner cards side by side.](docs/images/site-overview.png)

## From Writing to Publishing

1. **Draft manuscripts in the Writing Room (`/writer/`).** Manage chapters alongside a story wiki while your draft auto-saves to browser storage every 5 seconds. You can also drag and drop project export files (`.json`) from the desktop writing app.
2. **Review chapters and spelling in the Author Studio (`/studio/`).** Check episode counts, character counts, drafting status, and spelling suggestions at a glance, and upload cover art cropped to a 2:3 vertical ratio. Works co-authored with AI can carry an "AI Co-authored" badge.
3. **Publish and update instantly.** Author comment blocks and memo episodes are automatically stripped and dividers are normalized to `* * *` across the home screen, series page, and reader. Updating an already-published chapter preserves its existing view count and publish date.

### Built-in Korean Spell Checker

Detects and fixes 60+ common Korean spelling and spacing mistakes using in-browser rule-based checks. Manuscript text is never sent to an external server, and context-dependent expressions are never altered automatically.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

## Screens and Routes

| Screen | Route | Key Features |
| --- | --- | --- |
| Home | `/` | Live Popular TOP 10, genre shelves, keyword search, dark mode toggle |
| Series Detail | `/novel/…`, `/work/?id=…` | Cover banner, synopsis, episode list, favorites, resume reading |
| Reader | `/read/?n=…&e=…` | Nanum Myeongjo / Pretendard font switch, font size controls, prev/next episode navigation |
| Author Studio | `/studio/` | Writing Room sync, publish/update, metadata & cover editor, JSON backup/restore |
| Spell Checker | `/spell/` | Instant spelling and spacing correction for pasted drafts |
| Writing Room | `/writer/` | Integrated web writing workspace for episodes and worldbuilding wiki |
| Account · Policy | `/login/`, `/policy/` | Local author account switching and operating policies |

## Local Build and Cover Generation

Built as a Next.js 16 static export on Node.js 20+. Pushing to `main` automatically deploys to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

```sh
npm install
npm run build      # Generate static site in out/ (includes flatten-rsc.mjs)
npx serve out      # Preview locally on a static server
```

When hosting under a subpath such as GitHub Pages, pass `NEXT_PUBLIC_BASE_PATH` at build time:

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

<details>
<summary>ComfyUI Batch Cover Generation & Code Structure</summary>

Sample cover images are generated with local ComfyUI (Z-Image Turbo) and prompts in [`scripts/cover-prompts.json`](scripts/cover-prompts.json).

```sh
python scripts/gen_covers.py                       # Generate missing covers only
python scripts/gen_covers.py --force               # Regenerate all covers
python scripts/gen_covers.py --only 3fc6 --force   # Regenerate a specific title
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/): Next.js App Router pages and header, cover, search, and spell-check UI components
- [`src/lib/manuscript.js`](src/lib/manuscript.js): Converter from Writing Room manuscripts to reader-ready episodes
- [`src/lib/spell.js`](src/lib/spell.js): Rule-based Korean spelling and spacing correction engine
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js): Browser `localStorage` persistence and built-in sample series data
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/): Embedded web Writing Room and series cover assets
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs): Path-flattening script for static hosting RSC compatibility

</details>

## Notes

- Author accounts and serialized works are stored **only in your current browser**. Use **Export / Restore Backup** in the Author Studio when moving to another device or browser.
- Default sample works on the home screen are provided for layout preview and can be hidden in Studio settings.
