// 장면 구분선인지 본다. 편집기가 만든 { divider: true } 객체와, 본문에 글자로 적힌 *, * * *, ***, --- 를 모두 받는다.
export function isSceneBreak(p) {
  if (typeof p !== "string") return true;
  return /^\s*(?:(?:[*＊]\s*)+|-{3,}\s*)$/.test(p);
}
