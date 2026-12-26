// 시험에서 쓸 작품을 현재 카탈로그에서 고른다. 작품 id나 작품 수를 시험에 직접 적지 않는다.
import { OFFICIAL_WORKS, SEED_NOVELS } from "../../src/lib/novels.js";

export { SEED_NOVELS };
export const HIDDEN_WORKS = OFFICIAL_WORKS.filter((n) => !n.published);

export function pickNovel({ adult = false, minEpisodes = 3, genre = null } = {}) {
  const hit = SEED_NOVELS.find(
    (n) => n.kind !== "웹툰" && n.adult === adult && n.episodes.length >= minEpisodes && (!genre || n.genres.includes(genre)),
  );
  if (!hit) throw new Error(`카탈로그에 조건에 맞는 소설이 없어요 (adult=${adult}, ${minEpisodes}화 이상, 장르=${genre || "무관"})`);
  return hit;
}
