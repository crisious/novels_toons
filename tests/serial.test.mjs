import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, genres, research } from '../src/story.mjs'
import { visible, releaseBook, books, routes } from '../src/catalog.mjs'
import { existsSync } from 'node:fs'
const brief = {
  topic: '비밀의 해저 우체국',
  notes: '은색 물결에만 보이는 잉크\n발신인은 내일의 나',
  ending: '기차가 마지막 편지를 싣고 떠났다.',
}
test('Every genre produces ten chapters and fifty editable panels', () => {
  for (const genre of genres) {
    const b = compose({ ...brief, genre })
    assert.equal(b.episodes.length, 10)
    assert.equal(b.episodes.flatMap((ep) => ep.panels).length, 50)
    assert.equal(new Set(b.episodes.map((ep) => ep.title)).size, 10)
    assert.equal(b.episodes[9].panels.at(-1).text, brief.ending)
    assert.equal(b.art.place, '바다')
    assert.ok(!JSON.stringify(b).includes('undefined'))
    for (const note of brief.notes.split('\n'))
      assert.ok(b.episodes.some((ep) => ep.panels.some((p) => p.text.includes(note))))
  }
  assert.throws(() => compose({ topic: '  ' }))
})
test('Ordered agent scripts override stock plot and keep the original sequence', () => {
  const plot = Array.from(
    { length: 10 },
    (_, i) => '제' + (i + 1) + '화 장면' + i + ' | 좌' + i + ' | 우' + i + ' | 다음' + i,
  ).join('\n')
  const b = compose({ topic: '새 세계', plot })
  b.episodes.forEach((ep, i) =>
    assert.deepEqual(
      ep.panels.map((p) => p.text),
      ['장면' + i, '좌' + i, '우' + i, '다음' + i],
    ),
  )
})
test('Publication is isolated from drafts, and releases a chapter per interval', () => {
  const b = compose(brief)
  const now = Date.now()
  assert.equal(visible([b], now).length, 0)
  b.release = releaseBook(b, 10, 1, now)
  assert.equal(visible([b], now)[0].episodes.length, 1)
  assert.equal(visible([b], now + 86400000 - 1)[0].episodes.length, 1)
  assert.equal(visible([b], now + 86400000)[0].episodes.length, 2)
  assert.equal(visible([b], now + 9 * 86400000)[0].episodes.length, 10)
  assert.equal(visible([{ release: releaseBook(b, 10, 0, now) }], now)[0].episodes.length, 10)
})
test('Static exports include all catalog pages and 104 episodes', () => {
  assert.ok(routes.every((p) => existsSync('out' + p + 'index.html')))
  assert.equal(books[0].episodes.length, 104)
})
test('Research only sends the requested term and returns links to articles', async (t) => {
  const stub = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ query: { pages: [{ title: '달빛', extract: '예시 자료' }] } }),
  }))
  const result = await research('달빛')
  const url = new URL(stub.mock.calls[0].arguments[0])
  assert.equal(url.searchParams.get('gsrsearch'), '달빛')
  assert.equal(result[0].url, 'https://ko.wikipedia.org/wiki/' + encodeURIComponent('달빛'))
})
