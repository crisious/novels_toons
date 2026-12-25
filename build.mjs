import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, copyFileSync, writeFileSync, cpSync } from 'node:fs'
import { build } from 'esbuild'
import { routes } from './src/catalog.mjs'
import React from 'react'
import { renderToString } from 'react-dom/server'
const require = createRequire(import.meta.url)
const font = 'node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2'
mkdirSync('public', { recursive: true })
const localFont = existsSync(font)
if (localFont) {
  copyFileSync(font, 'public/type.woff2')
  const license = 'node_modules/pretendard/LICENSE'
  if (existsSync(license)) copyFileSync(license, 'public/Pretendard-License.txt')
}
writeFileSync(
  'public/font.css',
  localFont
    ? "@font-face{font-family:'Pretendard Variable';font-weight:100 900;font-display:swap;src:local('Pretendard Variable'),url('/type.woff2') format('woff2')}"
    : '/* Use the system font stack in offline builds. */',
)
await build({
  entryPoints: ['src/Art.jsx'],
  bundle: true,
  jsx: 'automatic',
  platform: 'node',
  packages: 'external',
  outfile: '.cache/art.cjs',
})
const { SampleCover } = require('./.cache/art.cjs')
mkdirSync('public/covers', { recursive: true })
for (let i = 0; i < 18; i++) {
  writeFileSync(
    'public/covers/' + i + '.svg',
    renderToString(React.createElement(SampleCover, { i })),
  )
}
if (existsSync('node_modules/next/dist/bin/next')) {
  const result = spawnSync(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'build', '--webpack'],
    { stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } },
  )
  process.exit(result.status ?? 1)
}
// Offline export for installations without the optional Next.js compiler.
// Both compilers render the same page tree and paths.
console.log('Offline React static export')
const options = {
  bundle: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
}
await build({
  ...options,
  entryPoints: ['src/Site.jsx'],
  platform: 'node',
  packages: 'external',
  outfile: '.cache/ssr.cjs',
})
const Site = require('./.cache/ssr.cjs').default
await build({ ...options, entryPoints: ['src/hydrate.jsx'], minify: true, outfile: 'out/site.js' })
copyFileSync('src/site.css', 'out/site.css')
cpSync('public', 'out', { recursive: true })
for (const path of routes) {
  const body = renderToString(React.createElement(Site, { path }))
  mkdirSync('out' + path, { recursive: true })
  writeFileSync(
    'out' + path + 'index.html',
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/ink.svg"><link rel="stylesheet" href="/font.css"><title>Stories &amp; Ink · 웹소설과 웹툰</title><link rel="stylesheet" href="/site.css"></head><body><div id="root" data-path="${path}">${body}</div><script defer src="/site.js"></script></body></html>`,
  )
}
console.log(routes.length, 'static routes in out/')
