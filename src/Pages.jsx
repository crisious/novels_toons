import { SourcesList } from './BookFile'
import { useEffect, useState } from 'react'
import { newId, home, bookLink, readLink, save, stored, tabLink, saveWork } from './catalog.mjs'
import { Icon, Cover } from './Site'
import { MyShelf, Comic } from './Workshop'
import { compose } from './story.mjs'

const rules = [
  ['안되요', '안 돼요'],
  ['안돼요', '안 돼요'],
  ['않되', '안 되'],
  ['않돼', '안 돼'],
  ['되요', '돼요'],
  ['되서', '돼서'],
  ['돼었', '되었'],
  ['몇일', '며칠'],
  ['뵈요', '봬요'],
  ['왠만', '웬만'],
  ['역활', '역할'],
  ['금새', '금세'],
  ['할께', '할게'],
  ['갈께', '갈게'],
  ['올께', '올게'],
  ['않되요', '안 돼요'],
  ['왠일', '웬일'],
  ['어의없', '어이없'],
  ['오랫만', '오랜만'],
  ['할수', '할 수'],
  ['수있', '수 있'],
  ['수없', '수 없'],
  ['안되겠다', '안 되겠다'],
  ['애기하다', '얘기하다'],
  ['뭐에요', '뭐예요'],
  ['어떻해', '어떡해'],
  ['설겆이', '설거지'],
  ['대단히히', '대단히'],
  ['  ', ' '],
  [' .', '.'],
  [' ,', ','],
]
function issues(text) {
  const results = []
  for (let index = 0; index < text.length; index++) {
    const rule = rules.find(([key]) => text.startsWith(key, index))
    if (rule) {
      results.push({ index, before: rule[0], after: rule[1] })
      index += rule[0].length - 1
    }
  }
  return results
}
function fix(text, items = issues(text)) {
  return [...items]
    .reverse()
    .reduce((s, r) => s.slice(0, r.index) + r.after + s.slice(r.index + r.before.length), text)
}
export function Spell() {
  const [text, set] = useState(''),
    [msg, say] = useState(''),
    items = issues(text)
  return (
    <main className="spell">
      <div>
        <h1>맞춤법 검사기</h1>
        <p>
          원고를 붙여 넣으면 자주 틀리는 표기와 띄어쓰기를 찾아 고쳐 드려요. 글은 이 브라우저 밖으로
          나가지 않아요.
        </p>
        <div className="box">
          <textarea
            aria-label="검사할 글"
            value={text}
            onChange={(e) => {
              set(e.target.value)
              say('')
            }}
            placeholder="검사할 글을 붙여 넣어 보세요. 예) 몇일 뒤에 다시 올께요. 그러면 안되요."
          />
          {text.trim() && (
            <div className="stack">
              <div className="pair">
                <b aria-live="polite">
                  {items.length
                    ? '고칠 곳을 ' + items.length + '개 찾았어요.'
                    : '고칠 곳을 찾지 못했어요.'}
                </b>
                <div className="flex">
                  {items.length > 0 && (
                    <button className="btn primary" onClick={() => set(fix(text, items))}>
                      모두 고치기
                    </button>
                  )}
                  <button
                    className="btn"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(fix(text, items))
                        say('복사했어요')
                      } catch {
                        say('글을 직접 선택해 복사해 주세요.')
                      }
                    }}
                  >
                    {msg || '고친 글 복사'}
                  </button>
                </div>
              </div>
              {items.slice(0, 30).map((r) => (
                <div key={r.index} className="pair correction">
                  <span>
                    {text.slice(Math.max(0, r.index - 8), r.index)}
                    <del>{r.before}</del> → <b>{r.after}</b>
                    {text.slice(r.index + r.before.length, r.index + r.before.length + 8)}
                  </span>
                  <button className="btn" onClick={() => set(fix(text, [r]))}>
                    고치기
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="muted">
          연재 중인 작품 전체를 한 번에 고치려면 <a href={home + 'studio/'}>작가 스튜디오</a>에서
          작품 옆 ‘맞춤법’ 버튼을 눌러 주세요.
        </p>
      </div>
    </main>
  )
}
async function localProof(password, salt) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 600000, hash: 'SHA-256' },
    key,
    256,
  )
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
function Studio({ user, works }) {
  const [msg, say] = useState(''),
    [proposed, set] = useState(null)
  async function importNovel(e) {
    const f = e.target.files[0]
    if (!f) return
    try {
      const obj = JSON.parse(await f.text()),
        raw = obj.novel || obj
      const list = raw.episodes || raw.chapters
      if (!raw.title || !Array.isArray(list) || list.length === 0) throw Error()
      const episodes = list
        .map((p, i) => ({
          title: String(p.title || i + 1 + '화'),
          body: String(p.body || p.content || p.text || ''),
        }))
        .filter((e) => e.body.trim())
      if (!episodes.length) throw Error()
      const work = {
        title: String(raw.title),
        owner: user,
        author: String(raw.author || user.split('@')[0]),
        summary: String(raw.description || raw.summary || ''),
        genre: String(raw.genre || '단편'),
        art: 11,
        kind: '웹소설',
        episodes,
        id: newId(),
      }
      work.release = { ...work, episodes: episodes.map((ep) => ({ ...ep, at: Date.now() })) }
      if (saveWork(work)) location.href = bookLink(work)
    } catch {
      say('제목과 회차별 본문이 담긴 집필실 파일을 골라 주세요.')
    }
  }
  function check(w) {
    const edited = {
      ...w,
      title: fix(w.title),
      summary: fix(w.summary),
      episodes: w.episodes.map((ep) => ({ ...ep, title: fix(ep.title), body: fix(ep.body) })),
    }
    edited.release = {
      ...edited.release,
      title: edited.title,
      summary: edited.summary,
      episodes: edited.episodes.map((ep, i) => ({ ...ep, at: w.release.episodes[i].at })),
    }
    set(edited)
    say(
      JSON.stringify(w) === JSON.stringify(edited)
        ? '고칠 곳이 없어요.'
        : '수정 내용을 연재본에 적용할까요?',
    )
  }
  return (
    <main className="desk wrap stack">
      <div className="pair">
        <h1>작가 스튜디오</h1>
        <button
          onClick={() => {
            save('user', null)
            location.reload()
          }}
        >
          로그아웃
        </button>
      </div>
      <p className="muted">{user} · 이 브라우저에 저장된 내 작품</p>
      <MyShelf {...{ works, user }} />
      <div className="box stack">
        <h2>웹소설 연재</h2>
        <label>
          집필실에서 내보낸 소설 파일로 연재하기
          <input type="file" accept=".json" onChange={importNovel} />
        </label>
        {works
          .filter((w) => w.kind === '웹소설' && w.owner === user)
          .map((w) => (
            <div key={w.id} className="pair">
              <a href={bookLink(w)}>
                {w.title} · {w.episodes.length}화
              </a>
              <button className="btn" onClick={() => check(w)}>
                맞춤법
              </button>
            </div>
          ))}
        {msg && <p>{msg}</p>}
        {proposed && msg.includes('적용') && (
          <div className="flex">
            <button
              className="btn primary"
              onClick={() => {
                if (saveWork(proposed)) location.reload()
              }}
            >
              모두 고치기
            </button>
            <button
              onClick={() => {
                set(null)
                say('')
              }}
            >
              취소
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
export function Account({ studio, user, works }) {
  const [error, show] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget,
      register = e.nativeEvent.submitter?.value === 'new'
    const email = form.elements.email.value.toLowerCase().trim(),
      pw = form.elements.password.value
    const accounts = stored('accounts', []),
      match = accounts.find((a) => a.email === email)
    if (!/^\S+@\S+\.\S+$/.test(email)) return show('이메일 주소를 확인해 주세요.')
    if (pw.length < 6) return show('비밀번호는 6자 이상 입력해 주세요.')
    if (register && match) return show('이미 있는 계정이에요. 로그인해 주세요.')
    if (!register && !match) return show('이 브라우저에 계정이 없어요. 계정 만들기를 눌러 주세요.')
    setBusy(true)
    try {
      const salt = match?.salt || newId(),
        proof = await localProof(pw, salt)
      if (match && match.proof !== proof) return show('비밀번호가 맞지 않아요.')
      if (register && !save('accounts', [...accounts, { email, salt, proof }])) return
      if (save('user', email)) location.href = home + 'studio/'
    } catch {
      show('이 기기의 계정 기능은 HTTPS 또는 로컬 주소에서 이용할 수 있어요.')
    } finally {
      setBusy(false)
    }
  }
  if (user) return <Studio {...{ user, works }} />
  return (
    <main className={'center ' + (studio ? 'studio' : 'login')}>
      <div className="box access">
        <div className="symbol">
          <Icon name={studio ? 'pen' : 'lock'} size={studio ? 28 : 24} />
        </div>
        {studio ? (
          <>
            <h1>작가 스튜디오</h1>
            <p className="muted">집필실에서 쓴 소설을 연재하려면 먼저 로그인해 주세요.</p>
            <a className="btn primary" href={home + 'login/'}>
              로그인하러 가기
            </a>
          </>
        ) : (
          <>
            <h1>로그인</h1>
            <p className="muted">작품을 관리하려면 로그인하세요</p>
            <form className="stack" onSubmit={submit}>
              <label>
                이메일
                <input
                  required
                  name="email"
                  type="email"
                  placeholder="hello@example.com"
                  autoComplete="username"
                />
              </label>
              <label>
                비밀번호
                <input
                  required
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="btn primary" value="enter" disabled={busy}>
                로그인
              </button>
              <div>
                <button className="muted underline" value="new" disabled={busy}>
                  계정 만들기
                </button>
                <p>
                  *처음이라면 이메일과 새 비밀번호를 적고 계정 만들기를 눌러 주세요. 이 기기에서만
                  쓰는 계정이에요.
                </p>
              </div>
            </form>
          </>
        )}
      </div>
    </main>
  )
}
export function Policy() {
  return (
    <main className="wrap stack desk">
      <h1>이용약관 · 운영 정책</h1>
      <h2>내 브라우저에 저장되는 서재</h2>
      <p>
        작품, 즐겨찾기, 읽던 회차와 계정 정보는 이 브라우저에만 보관됩니다. 이 기기의 다른 사용자도
        연재본을 볼 수 있습니다. 공개 사이트와 동기화되지 않으며 브라우저 데이터를 지우면
        사라집니다. 중요한 원고는 파일로 저장하세요.
      </p>
      <h2>자료의 사용</h2>
      <p>
        작성하거나 사용 권한을 확보한 자료만 올려 주세요. 자료 조사를 누르면 입력한 검색어가 한국어
        위키백과로 전송됩니다. 결과는 원문을 확인하고 출처를 밝혀 주세요.
      </p>
    </main>
  )
}
function Missing({ ready }) {
  return (
    <main className="empty">
      <p>{ready ? '이 브라우저에 공개된 회차가 없어요.' : '작품을 찾고 있어요.'}</p>
      <a className="btn" href={tabLink('웹툰')}>
        웹툰 목록
      </a>
    </main>
  )
}
export function Detail({ book: b, ready }) {
  const [favorites, set] = useState([]),
    [last, resume] = useState(0)
  useEffect(() => {
    if (b) {
      set(stored('favorites', []))
      resume(stored('read:' + b.id, 0))
    }
  }, [b?.id])
  if (!b) return <Missing ready={ready} />
  const fav = favorites.includes(b.id),
    back = b.kind === '웹툰' ? tabLink('웹툰') : home
  const start = last && last <= b.episodes.length ? last - 1 : 0
  return (
    <main className="detail">
      <section className="mast">
        <div className="blur">
          <Cover book={b} />
        </div>
        <div className="wrap">
          <div className="poster">
            <Cover book={b} />
          </div>
          <div className="info">
            <span className="kind">{b.kind === '웹툰' ? '웹툰' : '소설'}</span>
            <h1>{b.title}</h1>
            <div className="meta">
              <b>{b.author}</b> ·{' '}
              <span>
                <Icon name="eye" size={15} />
                {(b.views || 0).toLocaleString('en-US')}회 조회
              </span>{' '}
              · {b.episodes.length}화
            </div>
            <p>{b.genre}</p>
            <div className="actions flex">
              <a className="btn yellow" href={readLink(b, start)}>
                {last && last <= b.episodes.length ? '이어 읽기' : '첫 회차 읽기'}
              </a>
              <button
                className={'btn' + (fav ? ' liked' : '')}
                aria-pressed={fav}
                onClick={() => {
                  let next = fav ? favorites.filter((x) => x !== b.id) : [...favorites, b.id]
                  if (save('favorites', next)) set(next)
                }}
              >
                <Icon name="heart" size={18} />
                즐겨찾기
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap body">
        <section>
          <h2>작품 소개</h2>
          <p className="summary">{b.summary}</p>
          <SourcesList source={b.source} />
        </section>
        <section>
          <div className="pair">
            <h2>전체 {b.episodes.length}</h2>
            <a href={back} className="flex">
              <Icon name="back" size={12} />
              작품 목록
            </a>
          </div>
          <ul>
            {b.episodes.map((ep, i) => (
              <li key={i}>
                <a className="episode" href={readLink(b, i)}>
                  <div className="thumb">
                    <Cover book={b} />
                  </div>
                  <div>
                    <h3>{ep.title}</h3>
                    <p>
                      {i + 1}화{' '}
                      <span>{ep.date || new Date(ep.at).toLocaleDateString('ko-KR')}</span>
                      <span>
                        <Icon name="eye" size={12} /> {ep.views || 0}
                      </span>
                    </p>
                  </div>
                  <span className="free">무료</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
export function Reader({ book: b, q, ready }) {
  const i = Number(q.get('e')?.split('-ep').pop() || 1) - 1,
    ep = b?.episodes[i]
  useEffect(() => {
    if (ep) save('read:' + b.id, i + 1)
  }, [b?.id, i])
  if (!ep) return <Missing ready={ready} />
  const comic = b.kind === '웹툰',
    shown =
      b.sample && comic
        ? compose({ topic: b.title, genre: '모험', lead: '여우', friend: '토끼', notes: b.summary })
            .episodes[i]
        : ep
  return (
    <main className="reading stack">
      <a className="flex muted" href={bookLink(b)}>
        <Icon name="back" size={16} />
        {b.title}
      </a>
      <h1>
        {i + 1}화 {ep.title}
      </h1>
      {comic ? (
        <Comic episode={shown} />
      ) : (
        <article>
          {ep.body ||
            b.summary +
              '\n\n' +
              ep.title +
              '. 그날을 떠올리면 가장 먼저 바람 소리가 들린다. 길을 따라 가느다란 빛이 이어졌다.\n\n“우리, 이번엔 끝까지 가 보는 거야.”\n\n' +
              (i + 1) +
              '번째 기록을 덮었다.'}
          <br />
          {b.sample && <small className="muted">예시 원고</small>}
        </article>
      )}
      <div className="pair">
        {i > 0 ? (
          <a className="btn" href={readLink(b, i - 1)}>
            이전화
          </a>
        ) : (
          <span />
        )}
        <a className="btn" href={bookLink(b)}>
          회차 목록
        </a>
        {i + 1 < b.episodes.length ? (
          <a className="btn yellow" href={readLink(b, i + 1)}>
            다음화
          </a>
        ) : (
          <a className="btn yellow" href={comic ? tabLink('웹툰') : home}>
            다른 작품
          </a>
        )}
      </div>
    </main>
  )
}
