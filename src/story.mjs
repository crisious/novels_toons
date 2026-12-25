export const genres = ['미스터리', '판타지', 'SF', '모험', '일상', '로맨스']
export const emptyBrief = {
  topic: '',
  title: '',
  author: '',
  genre: '미스터리',
  lead: '여우',
  friend: '토끼',
  notes: '',
  plot: '',
  source: '',
  ending: '',
}
const tidy = (s) => String(s ?? '').trim()
const shorten = (s, length) => (s.length > length ? s.slice(0, length - 1) + '…' : s)
const sentences = (s) =>
  tidy(s)
    .split(/\n+|(?<=[.。!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
export function setting(text) {
  for (const [key, place] of [
    [/우주|은하|위성|행성|외계|화성/, '우주'],
    [/바다|항구|등대|해변|해저|파도|섬|고래|조개/, '바다'],
    [/서점|도서|책|서재|자료실/, '서재'],
    [/산속|나무|산길|숲|정원|벚꽃/, '숲'],
    [/얼음|눈보라|설산|북극|겨울/, '설원'],
    [/시계|종탑|시간/, '시계탑'],
    [/기차|열차|지하철|역사|기찻길/, '기차역'],
    [/편지|게시판|전단/, '게시판'],
    [/골목|가게|시장|학교/, '골목'],
    [/밤|달빛|별빛|유성/, '별밤'],
  ])
    if (key.test(text)) return place
  return null
}
const tones = {
  도시: 0,
  시계탑: 1,
  숲: 7,
  바다: 15,
  서재: 5,
  게시판: 10,
  별밤: 14,
  기차역: 2,
  골목: 6,
  설원: 3,
  우주: 8,
}
function arc(genre, clue, place, partner) {
  const heart = genre === '로맨스'
  if (heart || genre === '일상')
    return [
      [
        '오늘부터 둘이서',
        '문을 닫는 작은 사진관, 마지막 주문이 들어왔다.',
        '의뢰인은 사진 대신 이 문장을 남겼어.',
        '둘이서 열 장을 찍어 달라고?',
        '내일, 같은 시간에 여기서 보자.',
      ],
      [
        '한 칸의 거리',
        '두 번째 사진에 한 사람의 얼굴만 없다.',
        '왜 자꾸 프레임 밖으로 나가?',
        '네가 웃는 모습을 찍고 싶어서.',
        '필름 끝에 조그만 글씨가 나타났다.',
      ],
      [
        '오래된 약도',
        '사진 뒷면에 그려진 약도를 펼쳤다.',
        '여기, 처음 만났던 길이야.',
        '넌 그날을 기억하고 있었구나.',
        '그런데 그 자리에 이제 빈터만 남았다.',
      ],
      [
        '비 오는 오후',
        '비를 피하려고 낡은 처마 밑으로 뛰어들었다.',
        clue + '… 너한테는 어떤 의미야?',
        '그때 하지 못한 말이 있어.',
        '빗소리에 뒷말이 묻혔다.',
      ],
      [
        '지워진 이름',
        '밤새 인화한 사진을 나란히 걸었다.',
        '여기 찍힌 손, 우리 둘 말고 한 명이 더 있었어.',
        '사진관 주인 할머니잖아!',
        '할머니의 서랍에서 흰 봉투가 나왔다.',
      ],
      [
        '주문한 사람',
        '편지의 첫 줄에는 두 사람의 이름이 적혀 있었다.',
        '의뢰인이 할머니였어?',
        '사라지는 이곳을 대신 기억해 달래.',
        '아직 찍지 못한 것이 하나 있다.',
      ],
      [
        '약속을 잊은 날',
        '철거일이 하루 앞당겨졌다.',
        '나 혼자서라도 뛰어가야 해.',
        '잠깐! 카메라는 두고 갈 거야?',
        '낯익은 목소리에 발걸음을 멈췄다.',
      ],
      [
        '남은 두 장',
        '셔터를 누르려는 순간, 간판이 떨어졌다.',
        '큰일이야. 우리가 기억하던 모습이 사라졌어.',
        '그럼 우리가 기억하는 대로 다시 그리자.',
        '두 사람은 간판 뒤에 나란히 앉았다.',
      ],
      [
        '사진 밖에서',
        '그림을 완성하자 동네 사람들이 모여들었다.',
        '마지막 한 장은 누가 찍지?',
        '타이머를 켜고 나한테 와!',
        '열을 세기 전에 꼭 전하고 싶은 말.',
      ],
      [
        '열 번째 셔터',
        '사라진 가게 앞에 작은 전시회가 열렸다.',
        heart ? '좋아해. 오래전 그날부터.' : '우리 사진관을 열자. 여기서.',
        '나도 그 말을 기다렸어.',
        clue + ' — 첫 전시의 제목이자, 두 사람의 시작이었다.',
      ],
    ]
  if (['판타지', 'SF', '모험'].includes(genre)) {
    const device = genre === 'SF' ? '탐사선' : genre === '판타지' ? '마법 지도' : '나침반'
    return [
      [
        '도착하지 않은 신호',
        '사흘째 같은 신호가 반복됐다.',
        clue + '… 이게 구조 신호라고?',
        device + '에 새 좌표가 떴어!',
        '그곳은 지도에서 사라진 곳이었다.',
      ],
      [
        '반대 방향',
        '첫 번째 경계에 도착하자 모든 방향이 뒤집혔다.',
        '발자국이 우리 쪽으로 돌아오고 있어.',
        '그럼 뒷걸음으로 가 보자!',
        '등 뒤에서 닫혀 있던 문이 열렸다.',
      ],
      [
        '잃어버린 기록',
        place + ' 너머에는 오래된 기록 보관소가 있었다.',
        '여기에 왜 내 이름이 있지?',
        '날짜를 봐. 내일이잖아.',
        '기록 속의 둘은 이곳을 떠나지 못했다.',
      ],
      [
        '두 개의 내일',
        '갈림길에 서로 다른 두 풍경이 겹쳐 보였다.',
        '이쪽에서 누가 부르고 있어.',
        '안 돼! 신호가 끊겼어!',
        '손을 뻗었을 때 이미 길은 갈라져 있었다.',
      ],
      [
        '홀로 남은 길',
        '눈앞에서 마지막 불빛이 꺼졌다.',
        '어둠 속에서도 들리는 소리가 있어.',
        clue + '… 처음 신호와 같은 리듬이야.',
        '손가락으로 같은 박자를 두드렸다.',
      ],
      [
        '응답',
        '멀리서 작은 빛이 깜빡였다.',
        '거기 있어? 세 번이면 대답해 줘!',
        '하나, 둘, 셋. 들려?',
        '서로 다른 길의 끝이 한곳으로 이어졌다.',
      ],
      [
        '구조 요청의 주인',
        '신호는 낡은 녹음기 한 대에서 흘러나왔다.',
        '이 목소리, 미래의 우리야.',
        '저 문을 열면 내일이 반복된대.',
        '문까지 남은 시간은 단 1분.',
      ],
      [
        '새로운 좌표',
        '탈출로를 찾던 순간 기록의 뒷장이 보였다.',
        '지도에 없는 길을 그릴 수 있다면?',
        '방향은 내가 잡을게. 넌 달려!',
        '첫 걸음과 동시에 허공에 길이 생겼다.',
      ],
      [
        '끊어진 다리',
        '돌아갈 문이 눈앞에서 무너졌다.',
        '이대로 가면 우리 중 하나밖에 못 건너.',
        '처음에 어떻게 들어왔는지 기억해?',
        '손을 잡고 동시에 뒤로 뛰었다.',
      ],
      [
        '다시, 첫날',
        '익숙한 아침. 신호가 멈췄다.',
        '이제 그 기록에는 뭐라고 적혀 있어?',
        '빈 종이야! 내일부터는 우리가 쓰면 돼.',
        clue + ' — 지도에서 사라졌던 이름이 다시 빛났다.',
      ],
    ]
  }
  return [
    [
      '발신인 없는 편지',
      '자정, 문틈으로 봉투 한 장이 들어왔다.',
      '봉투에 적힌 건 딱 한 줄이야.',
      clue + '… 누가 우리한테 보낸 걸까?',
      '봉투 안의 시계가 거꾸로 돌기 시작했다.',
    ],
    [
      '사라진 1분',
      '같은 시각에 멈춘 시계가 또 있었다.',
      '두 시계에서 정확히 1분이 사라졌어.',
      '잠깐, 유리 안쪽에 무언가 새겨져 있어.',
      '작은 글씨는 오래된 장부의 쪽수였다.',
    ],
    [
      '기록실의 빈칸',
      '해당 페이지에 있던 사진이 뜯겨 있었다.',
      '우리가 찾는 흔적이 여기서 끊겨.',
      clue + '… 이 단어로 다시 찾아봐.',
      '책장 뒤에서 종이 스치는 소리가 났다.',
    ],
    [
      '목격자',
      '누군가 사진을 움켜쥐고 달아났다.',
      '저 끝을 막아 줘!',
      '잡았다! 그런데 이건… 내 사진이잖아?',
      '사진 속엔 두 사람이 기억하지 못하는 장소가 있었다.',
    ],
    [
      '낯익은 풍경',
      place + ' 한가운데. 사진과 똑같은 자리에 섰다.',
      '여기 와 본 적 있어. 오래전에.',
      '왜 그날만 기억나지 않는 거지?',
      '바닥의 돌 틈에 작은 열쇠가 끼어 있었다.',
    ],
    [
      '열쇠가 맞는 곳',
      '열쇠의 톱니는 분침 모양과 일치했다.',
      '이건 시계를 여는 열쇠였어.',
      '뚜껑 안에 또 편지가 있어!',
      '“기억하고 싶다면 1분을 돌려줘.”',
    ],
    [
      '거짓말',
      '편지의 필체를 대조하다 손이 멈췄다.',
      partner + '… 이건 네 글씨야.',
      '미안해. 약속 때문에 말할 수 없었어.',
      '창밖의 모든 불이 동시에 꺼졌다.',
    ],
    [
      '우리가 한 약속',
      '어둠 속에서 먼저 말을 꺼냈다.',
      '그때 나는 무엇을 잊고 싶어 했지?',
      clue + '… 그걸 혼자 지켜야 한다고 믿었어.',
      '사진 가장자리에서 두 손이 맞닿아 있었다.',
    ],
    [
      '멈춰 있던 초침',
      '자정까지 남은 시간은 1분.',
      '이번엔 둘이 함께 기억할래.',
      '그럼 같이 돌리자. 하나, 둘…',
      '딸깍. 열쇠가 부러지고 잊었던 밤이 돌아왔다.',
    ],
    [
      '마지막 수신인',
      '미래의 자신에게 쓴 첫 편지를 기억해 냈다.',
      '가장 소중한 걸 잊지 않으려고 보낸 거였어.',
      '이제 봉투는 필요 없겠네.',
      clue + ' — 두 사람의 기록에 비어 있던 마지막 줄이 채워졌다.',
    ],
  ]
}
const angles = [
  ['전경', '편지', '주인공', '친구', '시계'],
  ['시계', '주인공', '두 사람', '얼굴', '서재'],
  ['전경', '주인공', '친구', '편지', '얼굴'],
  ['질주', '주인공', '친구', '얼굴', '만남'],
  ['전경', '두 사람', '얼굴', '친구', '전경'],
  ['시계', '주인공', '친구', '두 사람', '편지'],
  ['편지', '얼굴', '친구', '만남', '전경'],
  ['전경', '주인공', '친구', '얼굴', '두 사람'],
  ['전경', '질주', '친구', '시계', '얼굴'],
  ['편지', '두 사람', '친구', '얼굴', '만남'],
]
export function compose(input) {
  const form = { ...emptyBrief, ...input }
  const { genre, lead, friend } = form
  const topic = tidy(form.topic)
  if (!topic) throw Error('소재나 원하는 이야기를 한 줄 이상 입력해 주세요.')
  const terms = sentences(topic),
    notes = tidy(form.notes).split(/\n+/).map(tidy).filter(Boolean)
  const clue = shorten(terms[0], 32)
  const loc =
    setting(topic + ' ' + form.notes) ||
    { SF: '우주', 모험: '바다', 일상: '골목', 판타지: '숲', 로맨스: '기차역' }[genre] ||
    '도시'
  const plot = tidy(form.plot)
    .split('\n')
    .map((x) => x.trim().replace(/^(?:제?\d+화|\d+[.)])\s*[:.\-]?\s*/, ''))
    .filter(Boolean)
  const rows = topic.split(/\n+/).map(tidy).filter(Boolean)
  const material = plot.length
    ? plot
    : rows.length === 10
      ? rows
      : terms.length >= 10
        ? terms
        : terms.slice(1)
  const arcData = arc(genre, clue, loc, friend)
  const title =
    tidy(form.title) ||
    shorten(clue, 22) +
      ' · ' +
      {
        로맨스: '너와의 열 장',
        일상: '작은 사진관',
        미스터리: '사라진 1분',
        모험: '돌아오는 신호',
      }[genreOrDefault(genre)]
  const scenes = [loc, loc, '서재', '골목', loc, '시계탑', '게시판', loc, loc, loc]
  const reminders =
    genre === '미스터리'
      ? [
          terms[0],
          '분침에 새겨진 숫자는 107.',
          '기록 보관소, 107쪽.',
          '사진 뒷면의 날짜는 오늘로부터 꼭 1년 전이었다.',
          '낡은 틈새에서 시계 초침 소리가 났다.',
          '안쪽에는 둘이 처음 만난 날이 새겨져 있었다.',
          '잉크가 번진 자리마다 똑같은 지문이 남아 있었다.',
          '시간을 되돌리는 대신 하나의 기억을 지웠던 밤.',
          '두 사람은 분침에 나란히 손을 얹었다.',
          '첫 장에는 두 사람의 이름이 나란히 적혀 있었다.',
        ]
      : genre === '일상' || genre === '로맨스'
        ? [
            terms[0],
            '두 번째 사진. 빈 의자만 빛을 받았다.',
            '약도에 남은 작은 동그라미 하나.',
            '비가 그칠 때까지 아직 오 분.',
            '유리창에 익숙한 얼굴이 비쳤다.',
            '벌써 여섯 장, 남은 필름은 네 장뿐이다.',
            '골목 끝에서 급한 발소리가 가까워졌다.',
            '기억 속의 간판은 유난히 밝은 노란색이었다.',
            '셔터가 내려가기까지 십 초.',
            '열 장의 사진 사이에 우리가 있었다.',
          ]
        : [
            terms[0],
            '거울을 보는 듯 발자국도 방향을 바꿨다.',
            '누군가 먼저 도착했다는 증거였다.',
            '같은 신호가 서로 다른 곳에서 들렸다.',
            '짧게 두 번, 길게 한 번.',
            '세 번째 불빛이 어둠을 밀어냈다.',
            '녹음기에 찍힌 날짜는 아직 오지 않은 날이었다.',
            '반대 방향에서 새 길이 빛나기 시작했다.',
            '처음 들어왔던 문이 거울처럼 일렁였다.',
            '지도 위에는 두 사람이 그린 길이 남아 있었다.',
          ]
  const episodes = arcData.map(([heading, ...lines], i) => {
    const part = material
      .slice(Math.floor((i * material.length) / 10), Math.floor(((i + 1) * material.length) / 10))
      .join(' ')
    const fact = notes
      .slice(Math.ceil((i * notes.length) / 10), Math.ceil(((i + 1) * notes.length) / 10))
      .join(' ')
    const location = setting(part) || setting(fact) || scenes[i]
    if (part && material.length >= 10) {
      const beats = part
        .split('|')
        .map((t) => t.trim())
        .filter(Boolean)
      if (!beats.length) throw Error(i + 1 + '화 줄거리를 확인해 주세요.')
      lines.splice(
        0,
        4,
        ...(beats.length >= 4
          ? [beats[0], beats[1], beats[2], beats.slice(3).join(' ')]
          : [
              beats[0],
              beats[1] ||
                [
                  '저기, 보여?',
                  '잠깐만. 처음부터 생각해 보자.',
                  '이제 알 것 같아.',
                  '이번엔 내가 앞장설게.',
                  '아직 늦지 않았어.',
                  '계속 말해 줘. 듣고 있어.',
                  '왜 그때 말하지 않았어?',
                  '여기까지 같이 왔잖아.',
                  '이제 남은 건 하나야.',
                  '드디어 여기까지 왔네.',
                ][i],
              beats[2] ||
                [
                  '이제 시작이야.',
                  '그때와 달라진 게 있어.',
                  '우리도 가 보자!',
                  '옆에 있을게.',
                  '다시 한번 해 보자.',
                  '나도 같은 생각이야.',
                  '말할 용기가 없었어.',
                  '너를 믿을게.',
                  '그래, 같이 가자.',
                  '네가 있어서 가능했어.',
                ][i],
              i === 9 ? '우리의 열 번째 기록, 끝.' : '다음 기록으로 이어진다.',
            ]),
      )
      heading = shorten(beats[0], 28)
    }
    const personal = part && material.length < 10 ? part : ''
    const central =
      [personal, fact ? '조사 수첩  ·  ' + fact : ''].filter(Boolean).join('\n') ||
      (material.length >= 10 ? '' : reminders[i])

    const panelText = [
      lines[0],
      lines[1],
      central,
      lines[2],
      (i === 9 && tidy(form.ending)) || lines[3],
    ]
    const panels = panelText.map((text, j) => {
      const angle = angles[i][j]
      const shot =
        j === 1
          ? '주인공'
          : j === 3
            ? '친구'
            : /카메라|사진|셔터|찍어/.test(text)
              ? '카메라'
              : /열쇠/.test(text)
                ? '열쇠'
                : /지도|약도/.test(text)
                  ? '지도'
                  : /기록|수첩|장부|책장|서점/.test(text)
                    ? '책'
                    : /편지|봉투/.test(text)
                      ? '편지'
                      : /시계|초침|분침/.test(text)
                        ? '시계'
                        : /달리|뛰어|달아|달려/.test(text)
                          ? '질주'
                          : angle === '서재'
                            ? '전경'
                            : angle
      const place = setting(text) || (angle === '서재' ? '서재' : location)
      const face =
        /웃|기쁘|드디어|좋아|고마|행복/.test(text) || i === 9
          ? '기쁨'
          : /미안|잃|슬프|어둠|무서워|울먹/.test(text) || i === 7 || i === 4
            ? '걱정'
            : /[!?]|놀라|깜짝|설마/.test(text) || i === 3
              ? '놀람'
              : '집중'
      return {
        text,
        shot,
        face,
        place,
        lead,
        friend,
        index: i * 5 + j,
        palette: tones[place] ?? 0,
        mode: j === 1 || j === 3 ? '대사' : '해설',
      }
    })
    return { title: heading, panels: panels.filter((p) => p.text) }
  })
  return {
    title,
    kind: '웹툰',
    summary: topic,
    author: tidy(form.author) || '새벽 작가',
    genre,
    art: { lead, friend, place: loc, palette: tones[loc], shot: '두 사람', face: '집중' },
    brief: form,
    episodes,
  }
}
function genreOrDefault(g) {
  return ['일상', '로맨스', '미스터리'].includes(g) ? g : '모험'
}
export async function research(term, signal) {
  const params = new URLSearchParams({
    action: 'query',
    origin: '*',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: term.trim(),
    gsrlimit: 4,
    prop: 'extracts',
    exintro: 1,
    explaintext: 1,
    exlimit: 4,
    exchars: 260,
    redirects: 1,
  })
  const response = await fetch('https://ko.wikipedia.org/w/api.php?' + params, {
    signal,
    credentials: 'omit',
  })
  if (!response.ok) throw Error()
  const data = await response.json()
  if (data.error) throw Error()
  return (data.query?.pages || [])
    .filter((p) => p.extract)
    .map((p) => ({
      title: p.title,
      text: p.extract,
      url: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(p.title),
    }))
}
