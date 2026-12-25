import ids from './ids.json' with { type: 'json' }
import stats from './stats.json' with { type: 'json' }
export const home = '/novels_toons/'
export const routes = [
  '/',
  home,
  ...[
    'studio',
    'login',
    'spell',
    'policy',
    'read',
    'create',
    'series',
    ...ids.map((id) => 'novel/' + id),
  ].map((p) => home + p + '/'),
]
export const tabs = [
  '⚡ 지금핫한',
  '실시간 랭킹',
  '웹소설',
  '웹툰',
  '판타지',
  '로맨스판타지',
  '현대판타지',
  '무협',
  '로맨스',
  'SF',
  '단편',
]
export const tabLink = (t) =>
  home + (!t || t === tabs[0] ? '' : '?tab=' + encodeURIComponent(t === tabs[1] ? 'rank' : t))
export const create = home + 'create/'
export const bookLink = (b) =>
  b.sample ? home + 'novel/' + b.id + '/' : home + 'series/?n=' + encodeURIComponent(b.id)
export const readLink = (b, i) =>
  home +
  'read/?n=' +
  encodeURIComponent(b.id) +
  '&e=' +
  encodeURIComponent(b.id.slice(0, 8) + '-ep' + (i + 1))
const names = [
  '달그림자 검객과 붓도사',
  '등불 배달부는 예언자를 자처하지 않았다',
  '야근 후 퇴마사는 생존 신호를 모은다',
  '용의 탑으로 가는 마지막 견습직업',
  '조연이 흑막 공작을 길들이는 법',
  '왕실 기록청에서 불사신을 은퇴시키기',
  'E급 수레꾼의 고양이는 버려진 별을 줍는다',
  '동물행동연구소, 소장님은 엄청난 괴짜',
  '내가 사라지면 네 일기가 공개된다',
  '인사만 했는데 영애들이 약혼을 청했다',
  '메모장',
  '오후의 단편집 책장',
  '이세계에서편의점을차렸다',
  '감나무의 계절',
  '[새벽작가]의 끄적끄적',
  '하루달 단편 그림',
  '하루의 짧은 만화',
  '웹툰 미리보기',
]
const genres = [
  '현대판타지',
  '판타지',
  '현대판타지',
  '정통판타지',
  '로맨스판타지',
  '로맨스판타지',
  '판타지',
  '현대판타지',
  '현대판타지',
  '로맨스',
  '단편',
  '단편',
  '판타지',
  '판타지',
  '단편',
  '단편',
  '로맨스',
  'SF',
]
const descriptions = [
  '달빛 아래 서로의 비법을 물려받은 두 사람.\n미래의 서당에서 시작된\n검과 붓의 한판 승부',
  '등불을 건넨 밤부터 도시의 시간이 거꾸로 흐른다. 성문을 닫기 전에 마지막 배달을 마쳐야 하는 소년의 이야기.',
  '네온 아래 숨겨진 서울의 밤, 막차가 끊기면 낯선 신호가 들린다.',
  '계단을 하나씩 오를수록 탑의 비밀이 풀린다.',
  '계약서에 이름을 쓰던 날, 공작이 먼저 손을 내밀었다.',
  '오래된 기록 한 권에 숨은 왕실의 비밀.',
]
const views = [
  7345, 7336, 5467, 4086, 2727, 2310, 1934, 1836, 1649, 1553, 909, 892, 805, 715, 185, 111, 101, 88,
]
const headings = [
  '다시 쓰는 규칙과 꿈',
  '뒷골목 서당',
  '그릇과 요리',
  '첫날의 하루',
  '욕심 테스트',
  '별 헤는 밤',
  '해 질 무렵의 약속',
  '각자의 보따리',
  '재료 다듬기',
  '빈자리 하나',
]
const parts = [
  '달빛',
  '약속',
  '거리',
  '그림자',
  '비밀',
  '새벽',
  '방과 후',
  '달력',
  '마지막 종',
  '잃어버린 시간',
  '안개',
  '선생님',
  '멈춘 시계',
]
const tails = ['의 표식', '과 바람', ' 속으로', '의 기억', '의 끝', '의 주인', ' 아래서', '의 편지']
export const books = ids.map((id, i) => ({
  id,
  title: names[i],
  sample: true,
  art: i,
  kind: i > 14 ? '웹툰' : '웹소설',
  author: ['푸른여우', '해솔', '모래', '나루', '봄비', '다온'][i % 6],
  genre: genres[i],
  views: views[i],
  summary: descriptions[i] || names[i] + ' · 작은 우연에서 시작된 이야기.',
  episodes: Array.from({ length: i === 0 ? 104 : 3 }, (_, n) => ({
    title: (i === 0 && headings[n]) || parts[(n + i) % 13] + tails[Math.floor(n / 13)],
    date: new Date(Date.UTC(2026, 1, 19 + Math.floor(n / 4))).toLocaleDateString('en-US', {
      timeZone: 'UTC',
    }),
    views: stats[n],
  })),
}))
export function stored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('ink:' + key)) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key, value) {
  try {
    localStorage.setItem('ink:' + key, JSON.stringify(value))
    return true
  } catch {
    window.dispatchEvent(new Event('ink:full'))
    return false
  }
}
export function visible(records, now) {
  return records.flatMap(({ release: r }) => {
    if (!r) return []
    const episodes = r.episodes.filter((ep) => ep.at <= now)
    return episodes.length ? [{ ...r, episodes }] : []
  })
}
export function releaseBook(work, number, intervalDays, now) {
  const { id, title, author, genre, summary, art, kind, episodes } = work
  const existing = work.release?.episodes || []
  const count = existing.filter((ep) => ep.at <= now).length
  return {
    id,
    title,
    author,
    genre,
    summary,
    art,
    kind,
    source: work.brief?.source,
    views: 0,
    episodes: episodes
      .slice(0, number)
      .map((ep, i) => ({
        ...ep,
        at:
          existing[i]?.at <= now
            ? existing[i].at
            : now + Math.max(0, i - count) * intervalDays * 86400000,
      })),
  }
}
export function saveWork(work) {
  const recent = stored('works', [])
  return save('works', [work, ...recent.filter((b) => b.id !== work.id)])
}

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
