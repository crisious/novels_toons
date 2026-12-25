import { useId } from 'react'
const palettes = [
  ['#172d4a', '#56779c', '#1e2c40', '#b9e4ff'],
  ['#091722', '#36414a', '#161820', '#ffad4b'],
  ['#112237', '#145684', '#1a2340', '#ff51cb'],
  ['#295888', '#dfefe9', '#324655', '#ffda73'],
  ['#5696d2', '#f6dfb2', '#704755', '#fff5da'],
  ['#3c2c27', '#d19155', '#251d28', '#ffdb8a'],
  ['#bc989a', '#ffe4a2', '#49353a', '#ff9249'],
  ['#68a8be', '#f8e6c5', '#27384b', '#ffffff'],
  ['#184576', '#4988be', '#11284a', '#a7d9ff'],
  ['#93bfdf', '#fff5d1', '#735547', '#f3c1be'],
  ['#274565', '#f9cd9b', '#674335', '#ffe183'],
  ['#20578a', '#f0b97e', '#402630', '#ffa54c'],
  ['#172849', '#df9453', '#202437', '#ffd264'],
  ['#4486c4', '#d6dff1', '#2d3446', '#ec7536'],
  ['#12427d', '#ec8b9c', '#132640', '#ffaa61'],
  ['#39587a', '#e3c8a4', '#283b5c', '#fef9dd'],
  ['#1c698a', '#ede5b5', '#153252', '#ff5440'],
  ['#a55d48', '#ffe9bc', '#7a4734', '#fff'],
]
const series = Array.from
function City({ dark, glow, seed }) {
  return (
    <>
      {[0, 1].map((layer) => (
        <g key={layer} opacity={layer ? 1 : 0.46}>
          {series({ length: 13 }, (_, i) => {
            const h = 32 + ((i * 43 + seed * 29 + layer * 53) % 113) + (layer ? 0 : 65)
            return (
              <g
                key={i}
                transform={'translate(' + (i * 39 - 20 + layer * 9) + ' ' + (354 - h) + ')'}
              >
                <path fill={dark} d="M0 0H41V240H0ZM8 0v-9h18v9M29 0v-22h2V0" />
                <path d="M0 0h41v3H0zm0 25h41v1H0Z" fill="#fff" opacity=".13" />
                {series({ length: 6 }, (_, k) => (
                  <rect
                    key={k}
                    x={5 + 11 * (k % 3)}
                    y={10 + 25 * Math.floor(k / 3)}
                    width="7"
                    height="8"
                    fill={glow}
                    opacity={((i * 127 + k * 77 + seed) % 9) / 12}
                  />
                ))}
              </g>
            )
          })}
        </g>
      ))}
    </>
  )
}
function Tower({ glow }) {
  return (
    <g stroke="#10151d" strokeWidth="4" fill="#1d2732">
      <path d="M182 345l12-232h92l13 232M179 113l9-15h104l8 15zM187 98l36-46 17-51 17 51 36 46z" />
      <path d="M205 193h73v140h-73zM201 119h77v70h-77Z" fill="#39404a" />
      <circle cx="240" cy="154" r="29" fill={glow} />
      <path d="M240 133v21l13 9" fill="none" />
      <path fill={glow} d="M213 240v-29h9v29zm21 0v-29h9v29zm21 0v-29h9v29z" />
      <path strokeWidth="2" d="M221 123l39-47M202 356l26-164M189 103h94" opacity=".45" />
    </g>
  )
}
function Forest({ ink, accent, seed }) {
  return (
    <>
      {series({ length: 24 }, (_, i) => {
        const x = 21 * i - 7,
          y = ((i * 73 + seed) % 125) + 78
        return (
          <path
            key={i}
            fill={ink}
            opacity={0.26 + (i % 5) * 0.16}
            transform={'translate(' + x + ' ' + y + ')'}
            d="M0 0l-22 57h11l-19 44h14l-22 39h35v97h6v-97h34l-23-39h14L9 57h12Z"
          />
        )
      })}
      {series({ length: 24 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 117) % 480}
          cy={((i * 41) % 280) + 70}
          r={2 + (i % 5)}
          fill={accent}
          opacity=".8"
        />
      ))}
    </>
  )
}
function Room({ shelf, light }) {
  return (
    <g transform="translate(0 -12)" stroke="#2d1b22" strokeWidth="3">
      <path d="M32 480V70h416v410" fill="#68412c" />
      <path d="M18 76h444l-9-20H29z" fill="#874e32" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={'translate(0 ' + (91 + i * 95) + ')'}>
          <rect x="49" width="381" height="82" fill={shelf ? '#362528' : '#ab7046'} />
          {shelf
            ? series({ length: 20 }, (_, j) => (
                <g
                  key={j}
                  transform={
                    'translate(' + (j * 18 + 58) + ' 78) rotate(' + (j % 6 === 0 ? -10 : 0) + ')'
                  }
                >
                  <path
                    fill={['#c07640', '#365882', '#bba070', '#737456', '#81443a'][(j + i * 3) % 5]}
                    d={'M0 0v-' + (50 + ((j * 43) % 26)) + 'h16V0Z'}
                  />
                  <path stroke="#f8ce87" strokeWidth="2" d="M3-8h10M3-40h10" />
                </g>
              ))
            : [0, 1, 2, 3].map((j) => (
                <g
                  key={j}
                  transform={'translate(' + (j * 85 + 75) + ' 11) rotate(' + (j % 2 ? 4 : -5) + ')'}
                >
                  <rect
                    width="57"
                    height="60"
                    stroke="none"
                    fill={['#a4d4da', '#f8d884', '#f4a0ad', '#f1d7be'][(i + j) % 4]}
                  />
                  <circle cx="30" r="4" fill="#674232" />
                </g>
              ))}
        </g>
      ))}
      <rect width="480" height="470" fill={light} stroke="none" opacity=".44" />
    </g>
  )
}
const ink = '#151725'
function Actor({
  species = '여우',
  clothes,
  face = '집중',
  x,
  y,
  scale = 1,
  flip = 1,
  tilt = 0,
  action = false,
}) {
  const bunny = species === '토끼',
    cat = species === '고양이',
    fur = bunny ? '#fff4df' : cat ? '#62677e' : '#e77336',
    pale = cat ? '#efdbbe' : '#fff3d7',
    happy = face === '기쁨',
    wow = face === '놀람',
    sad = face === '걱정'
  return (
    <g
      transform={
        'translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        scale * flip +
        ' ' +
        scale +
        ') rotate(' +
        tilt +
        ')'
      }
      stroke={ink}
      strokeWidth="3.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M-41 87Q-98 90-98 24Q-156 91-83 125L-46 130" fill={fur} />
      <path fill={pale} d="M-98 24q-26 32-24 54l9-8 7 15 6-17 13 5q-11-21-11-49Z" />
      <path d="M-40 115l-5 51h27L1 128l27 38h27l-16-58Z" fill="#26354e" />
      <path
        d="M-43 55Q-50 74-69 124Q-41 137-20 130L0 115L11 132L68 127Q52 87 47 54L26 36H-25Z"
        fill={clothes}
      />
      <path
        fill="#fff"
        opacity=".25"
        stroke="none"
        d="M-31 54l-21 70 16-4 9-50 28 28-4-24L9 85 35 55Z"
      />
      <path d="M-31 64L7 85 31 61M8 84v38" fill="none" />
      <path
        d={
          action ? 'M36 72Q60 64 81 12l21 12Q90 86 48 96' : 'M36 70Q41 102 5 99L6 122Q57 128 61 83'
        }
        fill={clothes}
      />
      <circle cx={action ? 95 : 6} cy={action ? 13 : 110} r="12" fill={fur} />
      <path fill={clothes} d="M-37 67Q-70 85-65 119l21 4 23-38" />
      <ellipse cx="-56" cy="122" rx="12" ry="10" fill={fur} />
      <path
        fill={bunny ? '#38a6a3' : '#ea4438'}
        d="M-13 45Q-63 32-100 53T-169 53l24 23-12 15q35 3 78-20t68-3Z"
      />
      <path fill={bunny ? '#42c9ba' : '#ff5949'} d="M-41 33q-12 9-2 23Q18 79 48 50l-6-21Z" />
      <g transform={'rotate(' + -tilt / 2 + ')'}>
        {[-1, 1].map((a) => (
          <g key={a} transform={'scale(' + a + ' 1)'}>
            <path
              d={bunny ? 'M7-34Q9-125 36-123Q59-121 33-24Z' : 'M11-35Q30-60 56-70L52-3Z'}
              fill={fur}
            />
            <path
              stroke="none"
              fill={bunny ? '#f0ac99' : ink}
              d={bunny ? 'M18-38Q23-102 34-110Q46-102 28-27Z' : 'M23-34L49-60 45-16Z'}
            />
          </g>
        ))}
        <path
          d="M-54-12Q-51-49 0-47Q49-46 54-10L63 6 54 5 61 18Q33 50 0 48Q-43 46-62 17L-53 13-65 9Z"
          fill={fur}
        />
        <path
          fill={pale}
          stroke="none"
          d="M-57 10Q-33 7 0 21Q28 6 56 10L45 17l9 1Q6 72-55 18l10-3Z"
        />
        {[-1, 1].map((a) => (
          <g key={a} transform={'scale(' + a + ' 1)'}>
            {happy ? (
              <path d="M13 5q10-16 20 0" fill="none" strokeWidth="5" />
            ) : (
              <>
                <ellipse cx="24" cy="1" rx={wow ? 11 : 6} ry="11" fill={wow ? 'white' : ink} />
                <circle cx="24" cy="0" r={wow ? 5 : 3} fill={wow ? ink : 'white'} stroke="none" />
              </>
            )}
            <path d={sad || wow ? 'M13-22l17 6' : 'M14-13l16-5'} fill="none" />
            <ellipse cx="37" cy="15" rx="9" ry="4" fill="#eb6f56" stroke="none" opacity=".6" />
          </g>
        ))}
        <path fill={ink} d="M-6 12Q0 9 6 12L0 17Z" />
        {wow ? (
          <ellipse cy="30" rx="6" ry="8" fill={ink} />
        ) : (
          <path
            d={
              happy ? 'M-12 24Q0 47 12 24Z' : sad ? 'M-9 31q9-8 18 0' : 'M-10 24q6 4 10-3 4 7 11 2'
            }
            fill={happy ? '#f27171' : 'none'}
          />
        )}
        {cat && <path d="M40 16l36-6m-37 13 32 4M-40 16l-36-6m37 13-32 4" />}
      </g>
    </g>
  )
}
export const locations = [
  '도시',
  '시계탑',
  '숲',
  '바다',
  '서재',
  '게시판',
  '별밤',
  '기차역',
  '골목',
  '설원',
  '우주',
]
export const shots = [
  '전경',
  '주인공',
  '친구',
  '두 사람',
  '질주',
  '얼굴',
  '편지',
  '시계',
  '만남',
  '카메라',
  '책',
  '열쇠',
  '지도',
]
export const moods = ['집중', '기쁨', '걱정', '놀람']
export const skins = ['여우', '토끼', '고양이']
export function Scene({
  place = '도시',
  shot = '두 사람',
  face = '집중',
  index = 0,
  palette = 0,
  lead = '여우',
  friend = '토끼',
  cover = false,
}) {
  const uid = 's' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const fill = (k) => 'url(#' + uid + k + ')'
  const [top, sky, dark, glow] = palettes[palette] || palettes[0]
  const light = fill('light'),
    base = cover ? 23 : 0,
    seed = index + palette,
    mirror = index % 2 === 1
  const moonX = cover && palette === 0 ? 364 : mirror ? 118 : 348
  const distant = shot === '만남' || (cover && [2, 6, 8, 9, 14, 15].includes(palette))
  const wide = shot === '전경' || ['카메라', '책', '열쇠', '지도'].includes(shot),
    run = shot === '질주',
    pair = shot === '두 사람' || shot === '만남' || run
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={cover ? '0 -180 480 720' : '0 0 480 360'}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={place + ' · ' + shot + ' · ' + face}
    >
      <defs>
        <linearGradient id={uid + 'sky'} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset=".63" stopColor={sky} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <radialGradient id={uid + 'light'}>
          <stop stopColor={glow} stopOpacity=".85" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <pattern id={uid + 'dot'} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle r=".8" cx="1" cy="1" fill="#080e23" opacity=".22" />
        </pattern>
      </defs>
      <rect y="-180" width="480" height="720" fill={fill('sky')} />
      {series({ length: 59 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 179) % 481}
          cy={((i * 319) % 425) - 176}
          r={(i % 3) * 0.65 + 0.3}
          fill="white"
          opacity={(i % 7) / 8}
        />
      ))}
      <g
        transform={
          'translate(' + moonX + ' ' + (cover && palette === 0 ? -42 : cover ? -25 : 80) + ')'
        }
      >
        <circle r="122" fill={light} />
        <circle r={cover ? 41 : 32} fill="#fff8df" />
        <path d="M-17-19l11 5 9 14 12 7-11 12-22-3-6-20Z" fill="#c1bed0" opacity=".24" />
      </g>
      {series({ length: 7 }, (_, i) => (
        <path
          key={i}
          transform={'translate(' + (((i * 237) % 551) - 150) + ' ' + (((i * 61) % 214) - 55) + ')'}
          d="M0 0l50-7 30-8 22 3 19-2 41 6 58 2 47 7-114-1-27 5-84-2Z"
          fill={sky}
          opacity=".5"
        />
      ))}
      <path
        d="M0 215L65 142 111 158 164 130 237 182 289 152 327 169 408 130 480 176V520H0Z"
        fill={dark}
        opacity=".46"
      />
      {place === '숲' || place === '설원' ? (
        <Forest ink={dark} accent={place === '설원' ? 'white' : glow} seed={seed} />
      ) : place === '서재' || place === '게시판' ? (
        <Room shelf={place === '서재'} light={light} />
      ) : place === '바다' || place === '우주' || place === '별밤' ? (
        <g>
          <path d="M0 209H480V460H0Z" fill={dark} />
          {series({ length: 36 }, (_, i) => (
            <rect
              key={i}
              x={(i * 77) % 468}
              y={214 + ((i * 17) % 165)}
              width={18 + (i % 5) * 9}
              height="2"
              fill={sky}
              opacity=".6"
            />
          ))}
          {place === '우주' && (
            <g transform="rotate(-20 158 104)">
              <circle cx="158" cy="104" r="68" fill="#d49273" />
              <ellipse
                cx="158"
                cy="104"
                rx="122"
                ry="14"
                stroke="#ffe788"
                strokeWidth="6"
                fill="none"
              />
            </g>
          )}
        </g>
      ) : (
        <City dark={dark} glow={glow} seed={seed} />
      )}
      {place === '시계탑' && (
        <g transform={cover ? 'translate(-33 -111) scale(1.12)' : 'translate(-8 0)'}>
          <Tower glow={glow} />
        </g>
      )}
      {place === '기차역' && (
        <g fill="#1e293a">
          <path d="M0 0H480L80 82V400H60V82H0ZM0 278H480V310H0Z" />
          <path fill={glow} d="M124 61h82v40h-82Z" />
        </g>
      )}
      <rect y="343" width="480" height="200" fill={dark} />
      {place === '도시' && (
        <path
          d="M0 268H480M0 276H480M52 268V367M164 268V367M276 268V367M388 268V367"
          stroke="#101624"
          strokeWidth="6"
        />
      )}
      {run &&
        series({ length: 26 }, (_, i) => (
          <path
            key={i}
            d={'M0 ' + ((i * 161) % 360) + 'l' + ((i * 179) % 416) + ' -38'}
            stroke="white"
            opacity=".56"
            strokeWidth={1 + (i % 3)}
          />
        ))}
      <g
        transform={
          (mirror ? 'translate(480 0) scale(-1 1) ' : '') +
          (distant
            ? 'translate(68 112) scale(.72)'
            : cover && palette === 0
              ? 'translate(53 32) scale(.78)'
              : '')
        }
      >
        {pair && (
          <Actor
            species={friend}
            face={face === '놀람' ? '걱정' : face}
            clothes="#345177"
            scale={cover ? 1.24 : 0.91}
            x={cover ? 340 : 338}
            y={cover ? 148 : 226}
            flip={-1}
            tilt={run ? 12 : 4}
            action={run}
          />
        )}
        {!wide && shot !== '편지' && shot !== '시계' && (
          <Actor
            species={shot === '친구' ? friend : lead}
            face={face}
            x={pair ? (cover ? 159 : 144) : index % 3 === 0 ? 266 : 214}
            y={cover ? 115 : shot === '얼굴' ? 220 : pair ? 185 + base : 201}
            scale={cover ? (pair ? 1.55 : 1.76) : shot === '얼굴' ? 2.54 : pair ? 1.15 : 1.49}
            clothes={
              shot === '친구'
                ? '#345177'
                : palette % 3 === 0
                  ? '#ebe4d2'
                  : palette % 3 === 1
                    ? '#e19a34'
                    : '#6fb0b5'
            }
            tilt={run ? 16 : ((index % 5) - 2) * 4}
            action={run || face === '놀람'}
          />
        )}
      </g>
      {shot === '편지' && (
        <g transform="translate(240 218) rotate(-12)" stroke={ink} strokeWidth="4">
          <rect x="-140" y="-88" width="280" height="176" rx="8" fill="#fff4ce" />
          <path d="M-140-84L0 24 140-84M-138 86l105-87m172 86L36-2" fill="none" />
          <circle r="24" fill="#d44c34" />
        </g>
      )}
      {shot === '시계' && (
        <g transform="translate(240 200)" stroke={ink} strokeWidth="6">
          <circle r="120" fill={glow} />
          <circle r="102" fill="#ffedbc" />
          {series({ length: 12 }, (_, i) => (
            <path key={i} transform={'rotate(' + i * 30 + ')'} d="M0-80V-95" />
          ))}
          <path d="M0-70V0L50 17" fill="none" strokeWidth="9" />
        </g>
      )}
      {shot === '카메라' && (
        <g transform="translate(240 200) rotate(-8)" stroke={ink} strokeWidth="5">
          <path d="M-112-62h64l16-22H30l15 22h67V74h-224Z" fill="#b5b6bc" />
          <rect x="-110" y="-34" width="220" height="90" fill="#2d3846" />
          <circle r="55" fill="#b5b6bc" />
          <circle r="42" fill="#305371" />
          <circle r="26" fill="#151931" />
          <circle cx="-12" cy="-14" r="12" fill="#7fc6cd" />
          <rect x="61" y="-52" width="34" height="22" rx="4" fill="#fff2ba" />
        </g>
      )}
      {shot === '책' && (
        <g transform="translate(240 216) rotate(-12)" stroke={ink} strokeWidth="4">
          {[-1, 1].map((dir) => (
            <g key={dir} transform={'scale(' + dir + ' 1)'}>
              <path d="M0-65Q70-91 157-70V89Q71 66 0 96Z" fill="#913333" />
              <path d="M0-74Q70-107 145-80V77Q70 51 0 86Z" fill="#fff2c7" />
              {[0, 1, 2, 3, 4].map((j) => (
                <path
                  key={j}
                  transform={'translate(0 ' + j * 22 + ')'}
                  d="M15-50q50-21 114-9"
                  stroke="#a79076"
                  strokeWidth="3"
                  fill="none"
                />
              ))}
            </g>
          ))}
        </g>
      )}
      {shot === '열쇠' && (
        <g transform="translate(223 211) rotate(-25)">
          <circle r="165" fill={light} />
          <path
            d="M-45 0H130v48h-21V22H90v20H72V17H-45Z"
            fill="#e8a439"
            stroke={ink}
            strokeWidth="5"
          />
          <circle cx="-59" cy="9" r="49" stroke={ink} strokeWidth="5" fill="#ffcf65" />
          <circle cx="-59" cy="9" r="25" stroke={ink} strokeWidth="5" fill={dark} />
        </g>
      )}
      {shot === '지도' && (
        <g transform="translate(240 185) rotate(10)" stroke={ink} strokeWidth="4">
          <path fill="#fff4ce" d="M-140-76l90-19 95 21 95-20V77L45 96l-95-21-90 22Z" />
          <path fill="none" d="M-50-94V74M45-73V95" stroke="#d9bc90" />
          <path d="M-110 61Q-91-81-30-12T95-38" strokeDasharray="8 6" fill="none" />
          <path stroke="#d73929" strokeWidth="8" d="M77-54l33 34m-33 0 33-34" />
        </g>
      )}
      {cover && palette === 1 && (
        <rect y="-180" width="480" height="720" fill="#10111a" opacity=".47" />
      )}
      {place === '시계탑' && cover && (
        <g>
          <circle cx="226" cy="289" r="149" fill={light} />
          <rect
            x="199"
            y="251"
            width="54"
            height="64"
            rx="10"
            stroke={dark}
            strokeWidth="4"
            fill="#ffd788"
          />
        </g>
      )}
      <rect y="-180" width="480" height="720" fill={fill('dot')} />
    </svg>
  )
}
export function SampleCover({ i }) {
  const place = [
    '도시',
    '시계탑',
    '골목',
    '시계탑',
    '도시',
    '서재',
    '숲',
    '숲',
    '별밤',
    '숲',
    '게시판',
    '서재',
    '기차역',
    '숲',
    '도시',
    '바다',
    '우주',
    '게시판',
  ][i]
  const shot = [
    '두 사람',
    '만남',
    '주인공',
    '전경',
    '두 사람',
    '주인공',
    '질주',
    '만남',
    '두 사람',
    '두 사람',
    '전경',
    '전경',
    '전경',
    '전경',
    '친구',
    '친구',
    '주인공',
    '편지',
  ][i]
  return (
    <Scene
      cover
      index={i}
      palette={i}
      lead={i === 0 ? '고양이' : skins[(i * 2) % 3]}
      friend={i === 0 ? '토끼' : skins[(i * 2 + 1) % 3]}
      face={moods[i % 4]}
      place={place}
      shot={shot}
    />
  )
}
