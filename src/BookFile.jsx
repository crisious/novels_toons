import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Scene } from './Art'

export function SourcesList({ source }) {
  if (!source) return null
  return (
    <details className="credits">
      <summary>참고 출처</summary>
      {source
        .split('\n')
        .filter(Boolean)
        .map((line, i) => (
          <p key={i}>
            {/^https?:\/\/[^\s]+$/.test(line) ? (
              <a href={line} rel="noopener noreferrer" target="_blank">
                {line} ↗
              </a>
            ) : (
              line
            )}
          </p>
        ))}
      {source.includes('ko.wikipedia.org/wiki/') && (
        <p>
          한국어 위키백과 기여자 · 문서 발췌 및 각색 ·{' '}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            rel="noopener noreferrer"
            target="_blank"
          >
            CC BY-SA 4.0
          </a>
        </p>
      )}
    </details>
  )
}

const styles = `
*{box-sizing:border-box}body{font:17px/1.6 system-ui,sans-serif;background:#101115;color:#eee;max-width:660px;margin:0 auto;padding:28px 16px 64px;overflow-wrap:anywhere}
a{color:inherit}header{margin:28px 0 42px}summary{cursor:pointer;color:#ffd200}nav{display:grid;gap:8px;margin:30px 0}nav a{padding:12px 16px;border-radius:8px;background:#28292c;text-decoration:none}
section{margin:80px 0 120px;scroll-margin-top:32px}figure{margin:30px 0;border:solid 2px black;border-radius:6px;overflow:hidden;break-inside:avoid}
svg{display:block;width:100%}figcaption{padding:18px;background:white;color:#111;text-align:center;white-space:pre-wrap;font-weight:600;word-break:keep-all}
.speech{padding:12px 18px 26px;border-radius:32px;width:fit-content;max-width:90%;position:relative;margin:0 auto -16px;border:2px solid}
footer{display:flex;justify-content:space-between}footer a{color:#ffd200}
@media print{header,section{break-after:page}figure{max-width:440px;margin:auto auto 24px}nav,footer{display:none}}
`
function Volume({ work }) {
  return (
    <>
      <header id="list">
        <h1>{work.title}</h1>
        <p>
          {work.author} · {work.genre} · 전 10화
        </p>
        <p>{work.summary}</p>
        <SourcesList source={work.brief?.source} />
        <nav>
          {work.episodes.map((e, i) => (
            <a key={i} href={'#ep' + i}>
              {i + 1}화　{e.title}
            </a>
          ))}
        </nav>
      </header>
      {work.episodes.map((e, i) => (
        <section id={'ep' + i} key={i}>
          <h2>
            {i + 1}화　{e.title}
          </h2>
          {e.panels.map((p, j) => (
            <figure key={j}>
              {p.mode === '대사' && <figcaption className="speech">{p.text}</figcaption>}
              <Scene {...p} />
              {p.mode !== '대사' && <figcaption>{p.text}</figcaption>}
            </figure>
          ))}
          <footer>
            <a href="#list">회차 목록</a>
            {i < 9 ? <a href={'#ep' + (i + 1)}>다음화 →</a> : <b>끝</b>}
          </footer>
        </section>
      ))}
    </>
  )
}
// Render only the reader. Source notes, profile, and editing controls stay on this device.
export function saveVolume(work) {
  const output = document.implementation.createHTMLDocument(work.title)
  output.documentElement.lang = 'ko'
  const head = output.head
  const style = output.createElement('style')
  style.textContent = styles
  const size = output.createElement('meta')
  size.name = 'viewport'
  size.content = 'width=device-width, initial-scale=1'
  const charset = output.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  head.prepend(charset, size, style)
  const root = createRoot(output.body)
  flushSync(() => root.render(<Volume work={work} />))
  const blob = new Blob(['<!doctype html>', output.documentElement.outerHTML], {
    type: 'text/html;charset=utf-8',
  })
  root.unmount()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = work.title + ' 전 10화.html'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}
