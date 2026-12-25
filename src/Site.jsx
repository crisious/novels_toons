import { useEffect, useState, useRef } from 'react'
import { books, home, stored, save, visible, tabs, tabLink, bookLink } from './catalog.mjs'
import { Account, Spell, Policy, Detail, Reader } from './Pages'
import { Workshop, MyShelf } from './Workshop'
import { Scene } from './Art'
const paths = {
  arrow: 'M5 12h14m-7-7 7 7-7 7',
  back: 'M19 12H5m7-7-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z',
  pen: 'M14 21h7M3 21l1-4L18 3c2-2 5 1 3 3L7 20Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5',
  lock: 'M5 11h14q2 0 2 2v7q0 2-2 2H5q-2 0-2-2v-7q0-2 2-2ZM7 11V7a5 5 0 0 1 10 0v4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 5 0 0 1 16 0v2',
  heart: 'M12 21C7 16 1 13 1 8a5.7 5.7 0 0 1 11-1A5.7 5.7 0 0 1 23 8c0 5-6 8-11 13Z',
  eye: 'M1 12Q12 -4 23 12Q12 28 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
}
export function Icon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Cover({ book: b }) {
  return b.art && typeof b.art === 'object' ? (
    <Scene {...b.art} index={2} cover />
  ) : (
    <img src={'/covers/' + (b.art ?? 0) + '.svg'} alt={b.title} draggable="false" />
  )
}
const nav = ['추천', '웹소설', '웹툰', '맞춤법', '작가 스튜디오']
const navlinks = [home, tabLink(nav[1]), tabLink(nav[2]), home + 'spell/', home + 'studio/']
function Header({ active, user, library }) {
  const [light, setLight] = useState(false),
    [q, query] = useState(''),
    dialog = useRef()
  useEffect(() => {
    setLight(stored('light', false))
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('light', light)
  }, [light])
  const [favorites, refresh] = useState([])
  const hits = library.filter((b) =>
    q.trim()
      ? [b.title, b.author, b.genre, b.kind]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      : favorites.includes(b.id),
  )
  function search() {
    refresh(stored('favorites', []))
    query('')
    dialog.current.showModal()
    dialog.current.querySelector('input').focus()
  }
  return (
    <header>
      <div className="bar">
        <h1 className="brand">
          <a href={home}>
            <span>S</span>Stories &amp; Ink
          </a>
        </h1>
        <nav>
          <ul>
            {nav.map((n, i) => (
              <li key={n}>
                <a key={n} href={navlinks[i]} className={i === active ? 'current' : ''}>
                  {n}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="tools">
          <button onClick={search} className="search" aria-label="작품 검색">
            <span>제목, 작가를 입력하세요.</span>
            <Icon name="search" size={22} />
          </button>
          <a className="pen" href={navlinks[3]} aria-label="맞춤법 검사기">
            <Icon name="pen" size={22} />
          </a>
          <a href={user ? navlinks[4] : home + 'login/'} aria-label={user ? '내 계정' : '로그인'}>
            <Icon name={user ? 'user' : 'lock'} size={22} />
          </a>
          <button
            className="theme"
            onClick={() => {
              setLight(!light)
              save('light', !light)
            }}
            aria-label={light ? '어두운 화면으로' : '밝은 화면으로'}
          >
            <Icon name={light ? 'moon' : 'sun'} />
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <div className="stack">
          <div className="pair">
            <strong>작품 검색</strong>
            <button aria-label="닫기" onClick={() => dialog.current.close()}>
              <Icon name="close" />
            </button>
          </div>
          <input
            placeholder="작품 제목, 작가, 장르로 찾기"
            aria-label="작품 제목, 작가, 장르로 찾기"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
          {!q.trim() && favorites.length > 0 && <h3>즐겨찾기</h3>}
          {hits.length ? (
            hits.map((b) => (
              <a className="result" key={b.id} href={bookLink(b)}>
                <div className="thumb">
                  <Cover book={b} />
                </div>
                <div>
                  <b>{b.title}</b>
                  <p className="muted">
                    {b.author} · {b.genre}
                  </p>
                </div>
              </a>
            ))
          ) : (
            <p className="muted">
              {q ? '맞는 작품이 없어요.' : '찾고 싶은 작품 이름을 입력해 주세요.'}
            </p>
          )}
        </div>
      </dialog>
    </header>
  )
}
function Footer({ user }) {
  return (
    <footer>
      <div className="wrap">
        <ul className="links">
          <li>
            <a href={home + 'policy/'}>
              <b>이용약관 · 운영 정책</b>
            </a>
          </li>
          <li>
            <a href={navlinks[3]}>맞춤법 검사기</a>
          </li>
          <li>
            <a href={navlinks[4]}>작가 스튜디오</a>
          </li>
          <li>
            {user ? (
              <button
                onClick={() => {
                  save('user', null)
                  location.href = home
                }}
              >
                로그아웃
              </button>
            ) : (
              <a href={home + 'login/'}>로그인</a>
            )}
          </li>
        </ul>
        <p>
          Stories &amp; Ink는 웹소설과 웹툰을 연재하는 개인 서재입니다. AI의 도움을 받은 작품도 올릴
          수 있어요.
          <br />
          계정과 작품, 읽던 회차는 이 브라우저에만 저장됩니다.
        </p>
        <div>© Stories &amp; Ink</div>
      </div>
    </footer>
  )
}
function Carousel({ items }) {
  const rail = useRef()
  function move(by) {
    const r = rail.current,
      end = r.scrollWidth - r.clientWidth,
      step = r.firstElementChild.offsetWidth + 6
    r.scrollTo({
      left:
        by > 0 && r.scrollLeft >= end - 2
          ? 0
          : by < 0 && r.scrollLeft < 2
            ? end
            : r.scrollLeft + by * step,
      behavior: 'smooth',
    })
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !rail.current.matches(':hover,:focus-within') &&
        !document.querySelector('dialog[open]')
      )
        move(1)
    }, 5000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="carousel">
      <div className="strip" ref={rail}>
        {items.map((b, i) => (
          <a className="slide" key={b.id} href={bookLink(b)}>
            <div className="art">
              <Cover book={b} />
            </div>
            <small>
              {i + 1} / {items.length}
            </small>
            <div className="headline">
              <b>
                {b.kind} · {b.genre}
              </b>
              <strong>{b.title}</strong>
              <p className="clamp">{b.summary}</p>
            </div>
          </a>
        ))}
      </div>
      {['back', 'arrow'].map((a, i) => (
        <button
          key={a}
          onClick={() => move(i ? 1 : -1)}
          aria-label={(i ? '다음' : '이전') + ' 배너'}
        >
          <Icon name={a} />
        </button>
      ))}
    </div>
  )
}
function Badges({ up, b }) {
  return (
    <span className="badges">
      <b>◷ {b.episodes.length === 10 && !b.sample ? '완결' : '연재'}</b>
      {up && <b>UP</b>}
    </span>
  )
}
export function Cards({ items, ranked = false, grid = false }) {
  return (
    <ul className={grid ? 'grid' : 'row'}>
      {items.map((b, i) => (
        <li key={b.id}>
          <a className="tile" href={bookLink(b)}>
            <div className="art">
              <Cover book={b} />
            </div>
            <Badges up={ranked && i < 3} b={b} />
            <div className="caption">
              <b className="clamp">{b.title}</b>
              <small>{b.sample ? b.views.toLocaleString('en-US') : b.episodes.length + '화'}</small>
              {ranked && <strong>{i + 1}</strong>}
            </div>
          </a>
        </li>
      ))}
    </ul>
  )
}
function Section({ children, to }) {
  return (
    <div className="section">
      <h2>{children}</h2>
      {to && (
        <button onClick={() => location.replace(tabLink(to))} aria-label={children + ' 더 보기'}>
          <Icon name="arrow" size={18} />
        </button>
      )}
    </div>
  )
}
function Promo({ spell }) {
  return (
    <a href={navlinks[spell ? 3 : 4]} className={'promo ' + (spell ? 'spell-link' : '')}>
      <div>
        <b>{spell ? '맞춤법 검사기' : '작가 스튜디오'}</b>
        <p>
          {spell
            ? '원고를 넣고 오타와 띄어쓰기를 살펴보세요'
            : '집필실 원고를 불러와 한 번에 연재해요'}
        </p>
      </div>
      <span>{spell ? '✏️' : '🖋️'}</span>
    </a>
  )
}
function Home({ library, tab, works, user }) {
  const custom = library.filter((b) => !b.sample),
    filtered = library.filter(
      (b) =>
        tab === tabs[1] ||
        tab === b.kind ||
        b.genre.includes(tab) ||
        (tab === '단편' && [14, 15, 16, 17].includes(b.art)),
    )
  const row = (...idx) => idx.map((i) => books[i])
  const toons = custom.filter((b) => b.kind === '웹툰')
  return (
    <main className="home">
      <div className="wrap">
        <ul className="chips">
          {tabs.map((t) => (
            <li key={t}>
              <button
                onClick={() => location.replace(tabLink(t))}
                className={t === tab ? 'active' : ''}
              >
                {t}
              </button>
            </li>
          ))}
        </ul>
        {tab === tabs[0] ? (
          <>
            <a className="callout" href={navlinks[4]}>
              ✍️ 집필실에서 쓴 이야기를 바로 연재해 보세요
              <span>
                <Icon name="arrow" size={14} />
              </span>
            </a>
            <Carousel items={books.slice(0, 6)} />
            <Cards items={books.slice(6, 12)} />
            <Section to={tabs[1]}>실시간 랭킹</Section>
            <ul className="row ranking">
              {library.slice(0, 12).map((b) => (
                <li key={b.id}>
                  <a href={bookLink(b)}>
                    <div className="mini">
                      <div className="art">
                        <Cover book={b} />
                      </div>
                      <Badges b={b} />
                    </div>
                    <p className="clamp">{b.title}</p>
                    <small>{b.kind}</small>
                  </a>
                </li>
              ))}
            </ul>
            <Promo />
            <Section to="웹소설">웹소설 인기작</Section>
            <Cards items={library.filter((b) => b.kind === '웹소설').slice(0, 6)} ranked />
            <Section to="판타지">추천 판타지 웹소설</Section>
            <Cards items={row(1, 3, 6, 11, 12, 13)} />
            <Promo spell />
            <Section to="로맨스판타지">추천 로맨스판타지</Section>
            <Cards items={row(4, 5, 9, 11, 12, 16)} />
            <Section to="현대판타지">추천 현대판타지</Section>
            <Cards items={row(0, 2, 4, 7, 8, 11)} />
            <Section to="웹툰">웹툰 · 단편 모음</Section>
            <Cards items={[...toons, ...row(10, 11, 14, 15, 16, 17)].slice(0, 6)} />
          </>
        ) : (
          <>
            {tab === '웹툰' && <MyShelf works={works} user={user} compact />}
            <Section>{tab === tabs[1] ? tab : tab + ' 작품'}</Section>
            {filtered.length ? (
              <Cards items={filtered} ranked={tab === tabs[1]} grid />
            ) : (
              <p className="empty">아직 작품이 없어요.</p>
            )}
          </>
        )}
      </div>
    </main>
  )
}
export default function Site({ path }) {
  const [state, set] = useState({ works: [], user: '', params: '', now: 0, ready: false })
  const [error, setError] = useState(false)
  const route = path.split('/')[2] || ''
  useEffect(() => {
    function update() {
      set({
        works: stored('works', []),
        user: stored('user', ''),
        params: location.search,
        now: Date.now(),
        ready: true,
      })
    }
    function warn() {
      setError(true)
    }
    update()
    window.addEventListener('ink:full', warn)
    window.addEventListener('storage', update)
    window.addEventListener('pageshow', update)
    const timer = setInterval(() => set((s) => ({ ...s, now: Date.now() })), 30000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', update)
      window.removeEventListener('pageshow', update)
      window.removeEventListener('ink:full', warn)
    }
  }, [])
  const { works, user, now, ready } = state,
    q = new URLSearchParams(state.params),
    tab = q.get('tab') === 'rank' ? tabs[1] : q.get('tab') || tabs[0]
  const library = [...visible(works, now), ...books]
  const book = library.find((b) => b.id === (q.get('n') || path.split('/')[3]))
  const active =
    route === 'spell'
      ? 3
      : route === 'studio'
        ? 4
        : route === 'create' || route === 'series'
          ? 2
          : route
            ? -1
            : tab === '웹툰'
              ? 2
              : tab === '웹소설'
                ? 1
                : 0
  const shared = { works, user, library, book, tab, q, ready }
  useEffect(() => {
    document.title =
      (book?.title ||
        { spell: '맞춤법 검사기', create: '웹툰 만들기', studio: '작가 스튜디오', login: '로그인' }[
          route
        ] ||
        '웹소설과 웹툰') + ' · Stories & Ink'
  }, [route, book?.title])
  return (
    <>
      <Header {...shared} active={active} />
      {error && (
        <div className="warning" role="alert">
          저장 공간이 부족하거나 저장 권한이 없어요. 작업을 파일로 보관해 주세요.
          <button onClick={() => setError(false)}>닫기</button>
        </div>
      )}
      {!route ? (
        <Home {...shared} />
      ) : route === 'spell' ? (
        <Spell />
      ) : route === 'login' || route === 'studio' ? (
        <Account {...shared} studio={route === 'studio'} />
      ) : route === 'policy' ? (
        <Policy />
      ) : route === 'create' ? (
        ready ? (
          <Workshop {...shared} />
        ) : (
          <main />
        )
      ) : route === 'read' ? (
        <Reader {...shared} />
      ) : (
        <Detail {...shared} />
      )}
      <Footer user={user} />
    </>
  )
}
