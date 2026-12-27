// 한국어 맞춤법 교정: 자주 틀리는 표기와 띄어쓰기를 규칙으로 찾는다.
// 서버 없이 브라우저에서만 돈다. 문맥에 따라 맞을 수도 있는 것은 넣지 않았고,
// 확실하지 않은 규칙은 level "check"(확인 필요)로 표시한다.

const H = "[가-힣]";
const NOT_H_AFTER = `(?!${H})`;

// '때'가 앞말과 붙어 하나의 복합명사·부사로 굳어진 예외 사전 (띄어쓰기 오탐 방지)
const TTAE_EXCEPTIONS = new Set([
  "물때",
  "밀물때",
  "썰물때",
  "들물때",
  "날물때",
  "한물때",
  "제때",
  "한때",
  "그때",
  "이때",
  "저때",
  "요때",
  "고때",
  "조때",
  "어느때",
  "아무때",
  "옛때",
  "철때",
  "겨울때",
  "가을때",
  "불때",
  "풀때",
  "흙때",
  "손때",
  "발때",
  "몸때",
  "옷때",
  "기름때",
  "얼굴때",
  "묵은때",
  "빨때",
  "굴때",
]);

function isTtaeException(wordWithTtae) {
  if (TTAE_EXCEPTIONS.has(wordWithTtae)) return true;
  if (wordWithTtae.endsWith("물때")) return true;
  return false;
}

// 어간이 '들'로 끝나는 동사(복수 접미사 '들'+높임 조사 '께'와 구분하기 위한 허용 목록)
const DEUL_VERB_STEMS = new Set([
  "들",
  "만들",
  "거들",
  "건들",
  "흔들",
  "뒤흔들",
  "받들",
  "붙들",
  "떠들",
  "쳐들",
  "치켜들",
  "맞들",
  "부여들",
  "움켜들",
  "거머들",
  "걷어들",
  "잡아들",
  "고쳐들",
  "올려들",
  "내려들",
  "들어들",
  "잠들",
  "길들",
  "물들",
  "철들",
  "정들",
  "손들",
  "편들",
  "나들",
  "드나들",
  "뛰어들",
  "기어들",
  "끼어들",
  "달려들",
  "덤벼들",
  "몰려들",
  "밀려들",
  "흘러들",
  "날아들",
  "굴러들",
  "걸어들",
  "돌아들",
  "찾아들",
  "따라들",
  "접어들",
  "스며들",
  "배어들",
  "젖어들",
  "녹아들",
  "섞여들",
  "숨어들",
  "파고들",
  "안겨들",
  "말려들",
  "휘말려들",
  "빨려들",
  "끌려들",
  "휩쓸려들",
  "시들",
  "찌들",
  "잦아들",
  "줄어들",
]);

// 받침 번호 (0이면 받침 없음, 8이면 ㄹ)
function jong(ch) {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 : -1;
}

// "$1 수 $2" 같은 고친 표기에 찾은 묶음을 끼워 넣는다
function expand(rep, m) {
  return rep.replace(/\$(\d)/g, (_, d) => m[Number(d)] || "");
}

// [틀린 표기(정규식), 고친 표기 또는 함수, 설명, 확실성]
const RULES = [
  // 되/돼
  [/됬/g, "됐", "‘되었’의 준말은 ‘됐’이에요."],
  [/뵜/g, "뵀", "‘뵈었’의 준말은 ‘뵀’이에요."],
  [new RegExp(`되요${NOT_H_AFTER}`, "g"), "돼요", "‘되어요’의 준말은 ‘돼요’예요."],
  [new RegExp(`되서${NOT_H_AFTER}`, "g"), "돼서", "‘되어서’의 준말은 ‘돼서’예요."],
  [/돼었/g, "되었", "‘되었’이 맞아요. (‘돼’는 ‘되어’의 준말)"],
  [/돼어/g, "되어", "‘되어’가 맞아요."],
  [/뵈요/g, "봬요", "‘뵈어요’의 준말은 ‘봬요’예요."],
  [/않돼/g, "안 돼", "부정의 ‘안’은 띄어 써요. ‘안 돼’가 맞아요."],
  [/않되/g, "안 되", "부정의 ‘안’은 띄어 써요. ‘안 되’가 맞아요."],
  [/안되요/g, "안 돼요", "‘안 돼요’로 띄어 쓰고 ‘돼요’로 적어요."],
  // 자주 틀리는 낱말
  [/몇 ?일/g, "며칠", "날짜를 물을 때는 ‘며칠’이에요."],
  [/어떻해/g, "어떡해", "‘어떻게 해’의 준말은 ‘어떡해’예요."],
  [/어떻케/g, "어떻게", "‘어떻게’가 맞아요."],
  [/금새/g, "금세", "‘금시에’의 준말은 ‘금세’예요."],
  [/왠만/g, "웬만", "‘웬만하다’가 맞아요."],
  [/왠일/g, "웬일", "‘웬일’이 맞아요."],
  [/왠걸/g, "웬걸", "‘웬걸’이 맞아요."],
  [/웬지/g, "왠지", "‘왜인지’의 준말은 ‘왠지’예요."],
  [/왠(?= )/g, "웬", "‘어찌 된’이라는 뜻이면 ‘웬’이에요. (‘왠’은 ‘왠지’에만 써요)"],
  [/설겆이/g, "설거지", "‘설거지’가 맞아요."],
  [/희안/g, "희한", "‘희한하다’가 맞아요."],
  [/어의없/g, "어이없", "‘어이없다’가 맞아요."],
  [/오랫만/g, "오랜만", "‘오래간만’의 준말은 ‘오랜만’이에요."],
  [/오랜동안/g, "오랫동안", "‘오랫동안’이 맞아요."],
  [/역활/g, "역할", "‘역할’이 맞아요."],
  [
    new RegExp(`(?<![가-힣0-9A-Za-z_-])구지(?![가-힣0-9A-Za-z_(-])`, "g"),
    (m, _ctx) => {
      const after = _ctx.text.slice(_ctx.index + m.length);
      // 부사 ‘굳이’는 뒤따르는 서술어·부사구(공백·쉼표 뒤 한글)를 수식할 때만 교정한다 (고유명사·문장 끝 명사 오탐 방지)
      return /^[,\s]+[가-힣]/.test(after) ? "굳이" : null;
    },
    "‘굳이’가 맞아요.",
  ],
  [/눈꼽/g, "눈곱", "‘눈곱’이 맞아요."],
  [/뒤치닥거리/g, "뒤치다꺼리", "‘뒤치다꺼리’가 맞아요."],
  [/내노라/g, "내로라", "‘내로라하다’가 맞아요."],
  [/설레임/g, "설렘", "‘설레다’의 명사형은 ‘설렘’이에요."],
  [/수근(?=[거대])/g, "수군", "‘수군거리다’가 맞아요."],
  [/가르키/g, "가리키", "방향을 짚을 때는 ‘가리키다’예요."],
  [/어쨋/g, "어쨌", "‘어쨌든’이 맞아요."],
  [/어쨌던/g, "어쨌든", "‘어쨌든’이 맞아요."],
  [/그리고 나서/g, "그러고 나서", "‘그러고 나서’가 맞아요."],
  [/바램(?=[이은을]|입니|이에|이야)/g, "바람", "‘바라다’의 명사형은 ‘바람’이에요."],
  [/거에요/g, "거예요", "받침 없는 말 뒤에는 ‘예요’를 써요."],
  [/아니예요/g, "아니에요", "‘아니다’ 뒤에는 ‘에요’를 써요."],
  [/일일히/g, "일일이", "‘일일이’가 맞아요."],
  [/깨끗히/g, "깨끗이", "‘깨끗이’가 맞아요."],
  [/곰곰히/g, "곰곰이", "‘곰곰이’가 맞아요."],
  [/틈틈히/g, "틈틈이", "‘틈틈이’가 맞아요."],
  [/번번히/g, "번번이", "‘번번이’가 맞아요."],
  [/따뜻히/g, "따뜻이", "‘따뜻이’가 맞아요."],
  [/솔직이/g, "솔직히", "‘솔직히’가 맞아요."],
  [/가만이/g, "가만히", "‘가만히’가 맞아요."],
  // -려고 / -ㄹ게 / -ㄹ걸 / -ㄹ거
  [/할려(?=고|면|는)/g, "하려", "‘하려고’가 맞아요. (‘ㄹ’을 넣지 않아요)"],
  [/갈려(?=고|면)/g, "가려", "‘가려고’가 맞아요."],
  [/볼려(?=고|면)/g, "보려", "‘보려고’가 맞아요."],
  [/을려(?=고|면)/g, "으려", "‘-으려고’가 맞아요."],
  [
    new RegExp(`(${H}+)께(요)?${NOT_H_AFTER}`, "g"),
    (_m, word, yo) => {
      const lastChar = word[word.length - 1];
      if (jong(lastChar) !== 8) return null;
      if (lastChar === "들" && !DEUL_VERB_STEMS.has(word)) return null;
      return `${word}게${yo || ""}`;
    },
    "약속을 나타낼 때는 ‘-ㄹ게’로 적어요.",
  ],
  [new RegExp(`(${H})껄${NOT_H_AFTER}`, "g"), (m, a) => (jong(a) === 8 ? `${a}걸` : null), "‘-ㄹ걸’로 적어요."],
  [new RegExp(`(${H})꺼(?=[야예에다요니])`, "g"), (m, a) => (jong(a) === 8 ? `${a} 거` : null), "‘-ㄹ 거’로 적고 띄어 써요."],
  [new RegExp(`(${H})껀(?=[데지가])`, "g"), (m, a) => (jong(a) === 8 ? `${a} 건` : null), "‘-ㄹ 건’으로 적고 띄어 써요."],
  // 띄어쓰기
  [/(할|갈|볼|줄|올|될|알|살|을|를|일)수 ?(있|없)/g, "$1 수 $2", "‘수’는 띄어 써요. (예: 할 수 있다)"],
  [/것같/g, "것 같", "‘같다’는 앞말과 띄어 써요."],
  [new RegExp(`(${H})줄 ?(?=알|몰)`, "g"), (m, a) => (jong(a) === 8 ? `${a} 줄 ` : null), "‘줄’은 앞말과 띄어 써요. (예: 할 줄 알다)"],
  [/거같/g, "거 같", "‘같다’는 앞말과 띄어 써요."],
  [
    new RegExp(`(${H}+)때(?=${NOT_H_AFTER}|[는도마에까의])`, "g"),
    (_m, word) => {
      const full = `${word}때`;
      if (isTtaeException(full)) return null;
      const lastChar = word[word.length - 1];
      return jong(lastChar) === 8 ? `${word} 때` : null;
    },
    "‘때’는 앞말과 띄어 써요. (예: 할 때)",
  ],
  // 문장부호
  [/ {2,}/g, " ", "빈칸이 두 번 이상 들어갔어요."],
  [/ +(?=[.,!?…])/g, "", "문장부호 앞에는 빈칸을 두지 않아요."],
  [/\.{3}/g, "…", "말줄임표는 ‘…’ 한 글자로 써요.", "style"],
];

// 글에서 고칠 곳을 찾는다. 겹치는 것은 앞의 것만 남긴다.
export function checkText(text) {
  if (!text) return [];
  const found = [];
  RULES.forEach(([re, rep, message, level], ruleIndex) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      let suggestion;
      if (typeof rep === "function") suggestion = rep(...m, { text, index: m.index });
      else suggestion = expand(rep, m);
      if (suggestion == null || suggestion === m[0]) continue;
      found.push({ start: m.index, end: m.index + m[0].length, original: m[0], suggestion, message, level: level || "fix", rule: ruleIndex });
    }
  });
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let last = -1;
  for (const f of found) {
    if (f.start >= last) {
      out.push(f);
      last = f.end;
    }
  }
  return out;
}

// 찾은 곳을 고쳐 쓴 글 (skip: 건너뛸 이슈의 start 값들)
export function applyFixes(text, issues, skip = new Set()) {
  let out = "";
  let pos = 0;
  for (const f of issues) {
    if (skip.has(f.start)) continue;
    out += text.slice(pos, f.start) + f.suggestion;
    pos = f.end;
  }
  return out + text.slice(pos);
}

export function fixAll(text) {
  return applyFixes(text, checkText(text));
}

// 작품 전체(제목·줄거리·회차 제목·본문)에서 고칠 곳을 모은다
export function checkNovel(novel) {
  const items = [];
  const push = (where, path, text) => {
    for (const issue of checkText(text)) items.push({ where, path, text, issue });
  };
  push("작품 제목", ["title"], novel.title);
  push("줄거리", ["synopsis"], novel.synopsis);
  (novel.episodes || []).forEach((ep, ei) => {
    push(`${ep.no}회 제목`, ["episodes", ei, "title"], ep.title);
    (ep.paragraphs || []).forEach((p, pi) => {
      if (typeof p === "string") push(`${ep.no}회 본문`, ["episodes", ei, "paragraphs", pi], p);
    });
    if (ep.authorComment) push(`${ep.no}회 작가의 말`, ["episodes", ei, "authorComment"], ep.authorComment);
  });
  return items;
}

// 경로의 글 하나를 바꾼 새 작품 객체
export function setAtPath(obj, path, value) {
  if (path.length === 0) return value;
  const [k, ...rest] = path;
  const copy = Array.isArray(obj) ? [...obj] : { ...obj };
  copy[k] = setAtPath(obj[k], rest, value);
  return copy;
}

export function getAtPath(obj, path) {
  return path.reduce((o, k) => (o == null ? o : o[k]), obj);
}

// 작품 전체를 한 번에 고친다 (문장부호 스타일 규칙은 빼고)
export function fixNovel(novel) {
  let n = novel;
  const groups = new Map();
  for (const it of checkNovel(novel)) {
    if (it.issue.level === "style") continue;
    const key = JSON.stringify(it.path);
    if (!groups.has(key)) groups.set(key, { path: it.path, issues: [] });
    groups.get(key).issues.push(it.issue);
  }
  for (const { path, issues } of groups.values()) {
    n = setAtPath(n, path, applyFixes(getAtPath(n, path), issues));
  }
  return { novel: n, count: [...groups.values()].reduce((s, g) => s + g.issues.length, 0) };
}

// 연재 전 집필실 원고(블록)에서 의심되는 곳 수
export function countManuscriptIssues(mv) {
  let n = 0;
  for (const e of mv.episodes || []) {
    for (const b of e.blocks || []) if (b.kind === "Describe") n += checkText(b.text || "").filter((i) => i.level !== "style").length;
  }
  return n;
}
