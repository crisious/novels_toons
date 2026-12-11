<div align="center">

# 📚 Novels&Toons

**직접 쓰고, 여기서 바로 연재하는 나만의 AI 웹소설·웹툰 사이트**

[![사이트 바로가기](https://img.shields.io/badge/사이트-바로가기-8b5cf6?style=for-the-badge)](https://crisious.github.io/novels_toons/)
[![GitHub Pages 배포](https://img.shields.io/github/actions/workflow/status/crisious/novels_toons/deploy.yml?branch=main&label=배포&style=for-the-badge)](https://github.com/crisious/novels_toons/actions)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)
![정적 사이트](https://img.shields.io/badge/서버-필요_없음-10b981)

🔗 **https://crisious.github.io/novels_toons/**

</div>

---

## ✨ 어떤 사이트인가요

웹소설과 웹툰을 연재하는 개인 서재입니다. 원고는 사이트에 함께 들어 있는 **집필실**에서 쓰고, 다 쓴 회차는 버튼 한 번으로 연재합니다. AI의 도움을 받은 작품도 환영해요. 그런 작품에는 ‘AI 협업’ 표시가 붙습니다.

서버도 데이터베이스도 없습니다. 모든 페이지가 정적 파일이라 GitHub Pages에 그대로 올라가고, 작가 계정과 연재 작품은 브라우저에 저장됩니다.

## 🧭 둘러보기

| 화면 | 주소 | 하는 일 |
| --- | --- | --- |
| 🏠 첫 화면 | `/` | 인기 TOP 10 가로 목록, 장르별 작품 탐색 |
| 📖 작품 | `/novel/…`, `/work/?id=…` | 표지 배너, 줄거리, 회차 목록, 즐겨찾기, 이어 읽기 |
| 👓 읽기 | `/read/?n=…&e=…` | 명조·고딕 전환, 글자 크기 조절, 이전·다음 회차 |
| ✍️ 작가 스튜디오 | `/studio/` | 집필실 원고 불러오기, 연재·업데이트, 작품 정보 고치기, 백업 |
| ✏️ 맞춤법 검사기 | `/spell/` | 붙여 넣은 글의 표기·띄어쓰기 교정 |
| 🖋️ 집필실 | `/writer/` | 회차·위키를 관리하며 글을 쓰는 집필 앱 |
| 🔐 로그인 · 📜 이용약관 | `/login/`, `/policy/` | 작가 계정, 운영 정책 |

검색 창, 어두운 화면, 첫 방문 안내도 들어 있어요.

## 🔗 집필실에서 연재까지

```
 집필실(/writer/)  ──저장──▶  브라우저 저장소
                                            │
                                            ▼
                      작가 스튜디오가 읽어서 회차 목록으로 변환
                                            │
                              [연재하기] / [업데이트]
                                            ▼
                         첫 화면 · 작품 페이지 · 읽기 화면에 공개
```

1. 스튜디오에서 **집필실 열기**를 눌러 글을 씁니다. 원고는 5초마다 저장돼요.
2. 스튜디오로 돌아오면 원고가 목록에 나타납니다. 회차 수, 글자 수, 집필 상태, 맞춤법 확인이 필요한 곳 수가 함께 보여요.
3. **연재하기**를 누르면 끝. 고친 원고는 **업데이트**로 다시 올리면 조회수와 날짜는 그대로 이어집니다.

변환할 때 작가용 주석 블록은 독자에게 보이지 않고, 메모 회차와 에피소드 그룹은 빠집니다. 구분선은 `* * *`로 바뀌고, 원하면 ‘집필 완료’ 회차만 올릴 수도 있어요. 데스크톱 집필실의 **프로젝트 내보내기** 파일(.json)을 끌어다 놓아도 됩니다.

## ✏️ 맞춤법 교정

자주 틀리는 표기와 띄어쓰기 60여 가지를 규칙으로 찾아 고칩니다. 예를 들면 이런 것들이에요.

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

연재할 때 자동으로 고치거나(기본으로 켜짐), 연재 중인 작품을 훑어 하나씩 고르거나, 맞춤법 검사기 페이지에 글을 붙여 넣어 쓸 수 있습니다. 글은 브라우저 밖으로 나가지 않습니다. 문맥을 이해하는 교정기는 아니라서, 뜻에 따라 맞을 수도 있는 표현은 일부러 건드리지 않아요.

## 🎨 표지 그림

예시 작품의 표지는 로컬 **ComfyUI**(Z-Image Turbo 모델)로 줄거리에 맞춰 그렸습니다. 작품마다 그림 설명은 `scripts/cover-prompts.json`에 있고, ComfyUI를 켠 상태에서 아래 명령으로 다시 그릴 수 있어요.

```bash
python scripts/gen_covers.py            # 없는 표지만 새로 그림
python scripts/gen_covers.py --force    # 전부 다시 그림
python scripts/gen_covers.py --only 3fc6 --force   # 한 작품만
```

내가 연재하는 작품은 스튜디오의 **정보 고치기 → 표지 그림 → 그림 고르기**로 원하는 그림을 넣으면 됩니다. 세로 2:3으로 알아서 잘라 줘요.

## 🚀 직접 실행하기

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run build      # 결과물이 out/ 폴더에 생깁니다
npx serve out      # 아무 정적 웹 서버로 열면 됩니다
```

하위 주소에 올릴 때는 그 경로를 알려 주고 빌드하세요.

```bash
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

`main` 브랜치에 올리면 GitHub Actions가 알아서 빌드해 GitHub Pages에 배포합니다(`.github/workflows/deploy.yml`).

<details>
<summary><b>📁 폴더 구조</b></summary>

```
src/
├─ app/                  페이지 (첫 화면, 작품, 읽기, 스튜디오, 맞춤법, 로그인, 이용약관)
├─ components/           머리말, 표지, 검색 창, 쿠키 안내, 맞춤법 패널 등
└─ lib/
   ├─ manuscript.js      집필실 원고 → 연재 회차 변환
   ├─ spell.js           맞춤법 규칙과 교정
   ├─ store.js           브라우저 저장소 (연재 작품, 계정, 즐겨찾기, 조회수)
   └─ novels.js          예시 작품
public/writer/           집필실 웹판
public/covers/           작품 표지 그림
scripts/
├─ gen_covers.py        ComfyUI로 표지 그리기
├─ cover-prompts.json   작품별 표지 그림 설명
└─ flatten-rsc.mjs       정적 내보내기 파일 이름 보정
```

</details>

## ⚠️ 알아 두세요

- 작가 계정과 연재 작품은 **이 브라우저에만** 저장됩니다. 다른 기기나 다른 브라우저에서는 보이지 않아요. 스튜디오의 **백업 파일 만들기 / 되살리기**로 옮길 수 있습니다.
- 첫 화면의 예시 작품과 본문은 화면 확인용 예문입니다. 스튜디오 설정에서 숨길 수 있어요.
- 표지 그림을 넣지 않은 작품은 집필실과 같은 색 조합의 그라데이션 표지로 보입니다.

---

<div align="center">

**집필실**에서 쓰고 · **Novels&Toons**에서 읽어요 🖋️

</div>
