// 시험에서 쓸 작품을 현재 카탈로그에서 고른다. 작품 id나 작품 수를 시험에 직접 적지 않는다.
import { join } from "node:path";
import { SEED_NOVELS } from "../../src/lib/novels.js";
import { TOONS_DIR } from "./helpers.mjs";

export { SEED_NOVELS };

export function pickNovel({ adult = false, minEpisodes = 3, genre = null } = {}) {
  const hit = SEED_NOVELS.find(
    (n) => n.kind !== "웹툰" && n.adult === adult && n.episodes.length >= minEpisodes && (!genre || n.genres.includes(genre)),
  );
  if (!hit) throw new Error(`카탈로그에 조건에 맞는 소설이 없어요 (adult=${adult}, ${minEpisodes}화 이상, 장르=${genre || "무관"})`);
  return hit;
}

export function pickToon({ minEpisodes = 2, minCuts = 3 } = {}) {
  const hit = SEED_NOVELS.find((n) => n.kind === "웹툰" && n.episodes.length >= minEpisodes && n.episodes.every((e) => e.images.length >= minCuts));
  if (!hit) throw new Error("카탈로그에 조건에 맞는 웹툰이 없어요");
  return hit;
}

// 업로드 시험용 웹툰 컷 파일 (ep화 n번째 컷)
export function toonCut(ep, n) {
  return join(TOONS_DIR, "..", pickToon().episodes[ep - 1].images[n - 1]);
}
export function toonDir() {
  return join(TOONS_DIR, pickToon().id);
}
