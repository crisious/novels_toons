import { saveVolume, SourcesList } from './BookFile'
import { useState } from 'react'
import { Scene, locations, shots, moods, skins } from './Art'
import { emptyBrief, genres, compose, research } from './story.mjs'
import {
  create,
  newId,
  save,
  saveWork,
  stored,
  tabLink,
  bookLink,
  releaseBook,
} from './catalog.mjs'
import { Icon, Cover } from './Site'
const editLink = (w) => create + '?edit=' + w.id
const own = (w, user) => !w.owner || w.owner === user
const web = tabLink('웹툰')
function download(work) {
  const a = document.createElement('a')
  const blob = new Blob(
    [JSON.stringify({ ...work, id: undefined, owner: undefined, release: undefined }, null, 2)],
    { type: 'application/json' },
  )
  a.href = URL.createObjectURL(blob)
  a.download = work.title + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function MyShelf({ works, user, compact }) {
  const mine = works.filter((w) => w.kind === '웹툰' && own(w, user))
  return (
    <section className={'shelf ' + (compact ? 'compact' : '')}>
      <div className="pair launch">
        <div>
          <h2>웹툰 제작실</h2>
          <p className="muted">소재와 조사 자료를 넣어 10화로 연재하세요.</p>
        </div>
        <a href={create} className="btn yellow">
          <Icon name="pen" size={18} />
          10화 웹툰 만들기
        </a>
      </div>
      {mine.map((w) => (
        <div key={w.id} className="pair project">
          <div className="flex">
            <div className="thumb">
              <Cover book={w} />
            </div>
            <div>
              <b>{w.title}</b>
              <small>
                {w.release
                  ? w.release.episodes.filter((ep) => ep.at <= Date.now()).length +
                    '화 연재 중' +
                    (w.release.episodes.some((ep) => ep.at > Date.now()) ? ' · 예약됨' : '')
                  : '미공개 초안'}{' '}
                · 총 10화
              </small>
            </div>
          </div>
          <div className="flex">
            {w.release && (
              <a href={bookLink(w)} className="btn">
                보러 가기
              </a>
            )}
            <a href={editLink(w)} className="btn">
              편집 · 연재
            </a>
          </div>
        </div>
      ))}
    </section>
  )
}
function Select({ label, value, options, update }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => update(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )
}
function Sources({ form, change }) {
  const [term, type] = useState(''),
    [results, set] = useState([]),
    [message, say] = useState(''),
    [loading, busy] = useState(false)
  async function run() {
    const keyword = term.trim() || form.topic.trim().slice(0, 80)
    if (!keyword) return say('조사할 검색어나 작품 소재를 입력해 주세요.')
    set([])
    busy(true)
    say('한국어 위키백과에서 자료를 찾고 있어요.')
    try {
      const result = await research(keyword, AbortSignal.timeout(10000))
      set(result)
      say(
        result.length
          ? '원문을 확인하고 참고할 자료를 골라 주세요.'
          : '검색 결과가 없어요. 짧은 검색어로 다시 시도해 보세요.',
      )
    } catch {
      say('자료를 불러오지 못했어요. 다른 검색어로 다시 시도하거나 조사한 내용을 직접 넣어 주세요.')
    } finally {
      busy(false)
    }
  }
  return (
    <section className="stack sources">
      <h2>
        소재 조사 <small>선택</small>
      </h2>
      <div className="flex">
        <input
          value={term}
          aria-label="조사 검색어"
          placeholder="검색어를 비우면 소재 앞 80자로 검색"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              run()
            }
          }}
          onChange={(e) => type(e.target.value)}
        />
        <button type="button" className="btn" disabled={loading} onClick={run}>
          <Icon name="search" size={16} />
          자료 조사
        </button>
      </div>
      <small className="muted" role="status">
        {message || '자료 조사를 누르면 검색어를 한국어 위키백과에 보냅니다.'}
      </small>
      {results.map((r) => (
        <div key={r.url} className="ref">
          <a target="_blank" href={r.url} rel="noreferrer">
            {r.title} ↗
          </a>
          <p>{r.text}</p>
          <button
            type="button"
            className="btn"
            disabled={form.source.includes(r.url)}
            onClick={() =>
              change({
                notes: [form.notes, r.text].filter(Boolean).join('\n'),
                source: [form.source, r.url].filter(Boolean).join('\n'),
              })
            }
          >
            {form.source.includes(r.url) ? '추가됨' : '조사 노트에 추가'}
          </button>
        </div>
      ))}
      <label>
        조사 노트
        <textarea
          rows={3}
          value={form.notes}
          onChange={(e) => change({ notes: e.target.value })}
          placeholder="에이전트가 조사한 배경, 사건, 핵심 단서를 적어 주세요. 한 줄씩 회차에 나눠 담습니다."
        />
      </label>
      <label>
        참고 출처
        <textarea
          rows={1}
          value={form.source}
          onChange={(e) => change({ source: e.target.value })}
          placeholder="원문 주소 또는 출처"
        />
      </label>
    </section>
  )
}
const request = `아래 소재를 조사해서 한국어 웹툰 10화의 대본을 써 줘. 신뢰할 만한 출처를 확인하고 사실과 창작을 구분해 줘. 각 화는 주인공과 친구가 등장하며 앞뒤 사건이 이어져야 해. 반드시 10줄로, 회차당 한 줄에 해설 | 주인공 대사 | 친구 대사 | 마지막 장면 순서로 작성해 줘. 출처는 대본과 분리해 줘.\n\n`
function loadStory(data) {
  if (
    typeof data?.title !== 'string' ||
    !data.title.trim() ||
    !Array.isArray(data.episodes) ||
    data.episodes.length !== 10
  )
    throw Error()
  const form = { ...emptyBrief }
  for (const k of Object.keys(form))
    if (typeof data.brief?.[k] === 'string') form[k] = data.brief[k]
  form.title = data.title
  form.topic = form.topic || String(data.summary || data.title)
  form.author = String(data.author || form.author)
  if (genres.includes(data.genre)) form.genre = data.genre
  const draft = compose(form)
  draft.summary = String(data.summary || draft.summary)
  const safeArt = (a, base) => {
    const out = { ...base }
    for (const [key, choices] of Object.entries({
      lead: skins,
      friend: skins,
      face: moods,
      place: locations,
      shot: shots,
      mode: ['해설', '대사'],
    }))
      if (choices.includes(a?.[key])) out[key] = a[key]
    if (Number.isInteger(a?.palette) && a.palette >= 0 && a.palette < 18) out.palette = a.palette
    return out
  }
  draft.art = safeArt(data.art, draft.art)
  draft.episodes = data.episodes.map((e, i) => {
    if (!Array.isArray(e.panels) || e.panels.length < 2 || e.panels.length > 12) throw Error()
    return {
      title: String(e.title || i + 1 + '화'),
      panels: e.panels.map((p, j) => {
        const text = typeof p === 'string' ? p : p.text
        if (typeof text !== 'string' || !text.trim()) throw Error()
        return { ...safeArt(p, draft.episodes[i].panels[j % 5]), text, index: i * 5 + j }
      }),
    }
  })
  return draft
}
function Brief({ user, launch }) {
  const cache = 'brief:' + (user || 'guest')
  const [form, set] = useState(() => stored(cache, emptyBrief)),
    [error, say] = useState(''),
    [copied, notice] = useState('')
  const change = (patch) => {
    say('')
    const next = { ...form, ...patch }
    set(next)
    save(cache, next)
  }
  const field = (k) => ({ value: form[k], onChange: (e) => change({ [k]: e.target.value }) })
  function start(e) {
    e.preventDefault()
    try {
      if (launch(compose(form))) save(cache, emptyBrief)
    } catch (err) {
      say(err.message)
    }
  }
  async function upload(e) {
    const file = e.target.files[0]
    if (!file) return
    try {
      const raw = await file.text()
      if (file.name.toLowerCase().endsWith('.txt')) {
        change({ topic: form.topic || file.name.slice(0, -4), plot: raw })
        notice('회차별 줄거리에 원고를 넣었어요.')
        return
      }
      const data = JSON.parse(raw)
      if (typeof data.topic === 'string' && !data.episodes) {
        const changes = {}
        for (const k of Object.keys(emptyBrief))
          if (typeof data[k] === 'string') changes[k] = data[k]
        if (!genres.includes(changes.genre)) changes.genre = emptyBrief.genre
        if (!skins.includes(changes.lead)) changes.lead = emptyBrief.lead
        if (!skins.includes(changes.friend)) changes.friend = emptyBrief.friend
        change({ ...emptyBrief, ...changes })
        notice('에이전트의 조사 자료와 설정을 불러왔어요.')
      } else launch(loadStory(data))
    } catch {
      say('제목과 10화 분량의 대본이 담긴 파일을 골라 주세요. 회차마다 2~12컷이 필요해요.')
    } finally {
      e.target.value = ''
    }
  }
  return (
    <main className="desk workshop stack">
      <a className="muted flex" href={web}>
        <Icon name="back" size={16} />
        웹툰 목록
      </a>
      <div className="pair">
        <h1>10화 웹툰 만들기</h1>
        <label className="btn file">
          원고 불러오기
          <input type="file" accept=".json,.txt" onChange={upload} />
        </label>
      </div>
      <p className="muted">
        소재를 넣으면 장르별 이야기 틀과 캐릭터 그림으로 10화 초안을 만듭니다. 완성된 대본은
        회차별로 넣을 수 있어요.
      </p>
      <form onSubmit={start} className="stack">
        <section className="box stack">
          <div className="pair">
            <h2>이야기 설정</h2>
            <button
              className="underline muted"
              type="button"
              onClick={() =>
                change({
                  topic: '해저 우체국에 도착한 미래의 편지',
                  title: '파도 아래 온 편지',
                  genre: '모험',
                  notes: '물속에서만 보이는 글씨가 편지의 비밀이다.\n수신인은 10년 뒤의 나다.',
                  ending: '그날부터 해저 우체국에는 매년 우리 이름으로 편지 한 통이 도착한다.',
                })
              }
            >
              예시 넣기
            </button>
          </div>
          <label>
            소재 또는 원하는 내용
            <textarea
              required
              rows={3}
              {...field('topic')}
              placeholder="예) 해저 우체국에 도착한 미래의 편지"
            />
          </label>
          <div className="fields">
            <label>
              작품 제목
              <input {...field('title')} placeholder="비워 두면 자동으로 정해요" />
            </label>
            <label>
              필명
              <input {...field('author')} placeholder="새벽 작가" />
            </label>
          </div>
          <div className="fields three">
            {[
              ['genre', '장르', genres],
              ['lead', '주인공', skins],
              ['friend', '친구', skins],
            ].map(([k, label, options]) => (
              <Select
                key={k}
                label={label}
                options={options}
                value={form[k]}
                update={(v) => change({ [k]: v })}
              />
            ))}
          </div>
        </section>
        <div className="box">
          <Sources form={form} change={change} />
        </div>
        <section className="box stack">
          <div className="pair">
            <h2>
              회차별 줄거리 <small>선택</small>
            </h2>
            <button
              type="button"
              className="muted underline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    request +
                      form.topic +
                      '\n장르 ' +
                      form.genre +
                      ' · 주인공 ' +
                      form.lead +
                      ' · 친구 ' +
                      form.friend +
                      '\n' +
                      form.notes +
                      '\n' +
                      form.ending,
                  )
                  notice('에이전트에게 보낼 요청문을 복사했어요.')
                } catch {
                  notice(request + form.topic)
                }
              }}
            >
              에이전트 요청문 복사
            </button>
          </div>
          {copied && <p className="muted">{copied}</p>}
          <p className="muted">
            한 줄에 한 화씩 10줄을 넣으면 대본을 우선합니다. 장면은 | 로 구분하세요. 짧은 메모는
            이야기 중간에 나눠 들어갑니다.
          </p>
          <textarea
            aria-label="회차별 줄거리"
            rows={4}
            {...field('plot')}
            placeholder="1화 첫 편지가 왔다 | 누가 보낸 거지? | 네 글씨잖아! | 봉투가 빛난다."
          />
          <label>
            원하는 결말
            <input {...field('ending')} placeholder="10화 마지막 컷에 들어갈 문장" />
          </label>
        </section>
        {error && <p role="alert">{error}</p>}
        <button className="btn yellow major" type="submit">
          10화 초안 만들기 <Icon name="arrow" size={18} />
        </button>
        <p className="muted">작성 내용과 초안은 이 브라우저에만 저장됩니다.</p>
      </form>
    </main>
  )
}
function Frame({ panel: p }) {
  return (
    <figure className={'frame ' + (p.mode === '대사' ? 'talk' : '')}>
      <Scene {...p} />
      <figcaption>{p.text}</figcaption>
    </figure>
  )
}
export function Comic({ episode }) {
  return (
    <div className="comic">
      {episode.panels.map((p, i) => (
        <Frame key={i} panel={p} />
      ))}
    </div>
  )
}
function Editor({ initial }) {
  const [work, set] = useState(initial),
    [number, index] = useState(0),
    [preview, view] = useState(false),
    [changed, change] = useState(false),
    [schedule, plan] = useState('전체 10화'),
    [error, say] = useState('')
  const { episodes, release } = work,
    ep = episodes[number],
    published = release?.episodes.filter((e) => e.at <= Date.now()).length || 0
  function update(patch) {
    const next = { ...work, ...patch, dirty: true }
    set(next)
    change(true)
    if (saveWork(next)) say('')
  }
  function updateEp(patch) {
    update({ episodes: episodes.map((e, i) => (i === number ? { ...e, ...patch } : e)) })
  }
  function alter(i, patch) {
    updateEp({ panels: ep.panels.map((p, j) => (i === j ? { ...p, ...patch } : p)) })
  }
  function jump(i) {
    index(i)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function publish() {
    if (
      !work.title.trim() ||
      episodes.some((e) => !e.title.trim() || e.panels.some((p) => !p.text.trim()))
    )
      return say('작품 제목, 회차 제목, 비어 있는 컷의 문장을 모두 채워 주세요.')
    const amount = schedule === '한 화씩' ? Math.min(10, published + 1) : 10
    const days = schedule === '매일 1화' ? 1 : schedule === '매주 1화' ? 7 : 0
    const now = Date.now()
    const r = releaseBook(work, amount, days, now)

    if (saveWork({ ...work, release: r, dirty: false })) location.href = web
  }
  function pause() {
    if (
      window.confirm('연재를 중지할까요? 예약을 취소하고 10화 원고는 초안으로 남겨요.') &&
      saveWork({ ...work, release: null, dirty: false })
    )
      location.href = web
  }
  return (
    <main className="desk workshop stack editor">
      <div className="pair">
        <a className="flex muted" href={web}>
          <Icon name="back" size={16} />
          웹툰 목록
        </a>
        <div className="flex">
          <button className="btn" onClick={() => download(work)}>
            원고 저장
          </button>
          <a className="btn yellow" href="#publish">
            연재 설정
          </a>
        </div>
      </div>
      <div className="pair">
        <h1>{work.title || '제목 없음'}</h1>
        <small className="muted">
          {changed ? '초안 자동 저장' : '총 10화'} ·{' '}
          {published ? published + '화 연재 중' : '미공개'}
        </small>
      </div>
      <details className="box">
        <summary>작품 정보와 표지 편집</summary>
        <div className="stack">
          <div className="fields">
            <label>
              작품 제목
              <input value={work.title} onChange={(e) => update({ title: e.target.value })} />
            </label>
            <label>
              필명
              <input value={work.author} onChange={(e) => update({ author: e.target.value })} />
            </label>
          </div>
          <label>
            작품 소개
            <textarea value={work.summary} onChange={(e) => update({ summary: e.target.value })} />
          </label>
          <div className="flex">
            <div className="thumb">
              <Cover book={work} />
            </div>
            {[
              ['place', '표지 배경', locations],
              ['shot', '표지 구도', shots],
              ['face', '표정', moods],
            ].map(([k, label, options]) => (
              <Select
                key={k}
                label={label}
                options={options}
                value={work.art[k]}
                update={(v) => update({ art: { ...work.art, [k]: v } })}
              />
            ))}
          </div>
          <SourcesList source={work.brief?.source} />
        </div>
      </details>
      <div className="chooser">
        {episodes.map((e, i) => (
          <button key={i} aria-pressed={number === i} onClick={() => jump(i)}>
            {i + 1}화
          </button>
        ))}
      </div>
      <div className="pair">
        <h2>
          {number + 1}화 · {ep.panels.length}컷
        </h2>
        <button className="btn" onClick={() => view(!preview)}>
          {preview ? '편집하기' : '미리보기'}
        </button>
      </div>
      {preview ? (
        <>
          <h1>{ep.title}</h1>
          <Comic episode={ep} />
        </>
      ) : (
        <>
          <label>
            회차 제목
            <input value={ep.title} onChange={(e) => updateEp({ title: e.target.value })} />
          </label>
          {ep.panels.map((p, i) => (
            <section className="panelEdit box" key={i}>
              <Frame panel={p} />
              <div className="stack">
                <label>
                  {i + 1}컷 · {p.mode}
                  <textarea
                    rows={2}
                    value={p.text}
                    onChange={(e) => alter(i, { text: e.target.value })}
                  />
                </label>
                <div className="fields">
                  {[
                    ['place', '배경', locations],
                    ['shot', '구도', shots],
                    ['face', '표정', moods],
                    ['mode', '글 배치', ['대사', '해설']],
                  ].map(([k, label, options]) => (
                    <Select
                      key={k}
                      label={label}
                      value={p[k]}
                      options={options}
                      update={(val) => alter(i, { [k]: val })}
                    />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </>
      )}
      <div className="pair">
        <button className="btn" disabled={!number} onClick={() => jump(number - 1)}>
          이전화
        </button>
        <span>{number + 1} / 10</span>
        <button className="btn" disabled={number === 9} onClick={() => jump(number + 1)}>
          다음화
        </button>
      </div>
      <section className="box stack" id="publish">
        <h2>연재 설정</h2>
        <p className="muted">
          이 브라우저의 웹툰 목록에 표시합니다. 수정한 초안은 다시 연재할 때 반영됩니다.
        </p>
        {release && (
          <p>
            현재 {published}화 공개 · {release.episodes.length - published}화 예약
          </p>
        )}
        <Select
          label="공개 방식"
          value={schedule}
          options={
            published === 10 ? ['전체 10화'] : ['전체 10화', '한 화씩', '매일 1화', '매주 1화']
          }
          update={plan}
        />
        {schedule.includes('매') && (
          <small>
            다음 한 화를 지금 공개하고 남은 회차는 {schedule === '매일 1화' ? '하루' : '일주일'}{' '}
            간격으로 공개해요. 이전 예약은 새 일정으로 바뀝니다.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="btn yellow major" onClick={publish}>
          {schedule === '한 화씩'
            ? Math.min(published + 1, 10) + '화까지 연재하기'
            : schedule === '전체 10화'
              ? '10화 전체 연재하기'
              : '예약 연재 시작'}
        </button>
        {release && (
          <button className="muted underline" onClick={pause}>
            연재 중지
          </button>
        )}
      </section>
      <section className="box stack">
        <h2>소장용 만화</h2>
        <p className="muted">
          공개 전 회차까지 포함한 10화 전체를 그림과 함께 한 파일로 저장합니다. 다른 기기에서도
          브라우저로 열어 볼 수 있어요.
        </p>
        <button className="btn" onClick={() => saveVolume(work)}>
          10화 만화 내려받기
        </button>
      </section>
    </main>
  )
}
export function Workshop({ q, works, user }) {
  const find = works.find((w) => w.id === q.get('edit') && own(w, user) && w.kind === '웹툰')
  const [work, set] = useState(find)
  function launch(w) {
    const next = { ...w, owner: user || '', id: newId() }
    if (!saveWork(next)) return false
    history.replaceState(null, '', editLink(next))
    set(next)
    window.scrollTo(0, 0)
    return true
  }
  if (work) return <Editor initial={work} />
  return <Brief user={user} launch={launch} />
}
