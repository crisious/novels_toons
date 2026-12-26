"use client";
import Link from "next/link";
import { useMemo } from "react";
import Cover, { TypeBadges } from "./Cover";
import { ArrowRightIcon, BookIcon, HeartIcon, TrashIcon } from "./Icons";
import { SEED_NOVELS } from "@/lib/novels";
import { visibleEpisodes } from "@/lib/schedule.mjs";
import {
  clearReadingHistory,
  novelHref,
  readHref,
  removeLastRead,
  useFavorites,
  useLastRead,
  usePrefs,
  usePublished,
  useStorageConsent,
  useViews,
} from "@/lib/store";

export default function LibraryView() {
  const [published, , pubReady] = usePublished();
  const [favorites, setFavorites, favReady] = useFavorites();
  const [lastRead, , lastReady] = useLastRead();
  const [views] = useViews();
  const [prefs, setPrefs] = usePrefs();
  const [consent, , consentReady] = useStorageConsent();

  const ready = pubReady && favReady && lastReady && consentReady;
  const declined = consent === "declined";
  const hideAdult = !!prefs.hideAdult;

  // 즐겨찾기·이어 읽기 대상은 공식 연재작 표시 설정과 무관하게 찾아준다 (단, 미래 예약 회차는 독자에게 숨긴다)
  const novelMap = useMemo(() => {
    const now = Date.now();
    const map = new Map();
    for (const n of SEED_NOVELS) {
      map.set(n.id, { ...n, views: (n.views || 0) + (views[n.id] || 0), episodes: visibleEpisodes(n, now) });
    }
    for (const n of published) {
      map.set(n.id, { ...n, views: (n.views || 0) + (views[n.id] || 0), episodes: visibleEpisodes(n, now) });
    }
    return map;
  }, [published, views]);

  const recentEntries = useMemo(() => {
    const list = Object.entries(lastRead || {})
      .reverse()
      .map(([novelId, epId]) => {
        const novel = novelMap.get(novelId);
        if (!novel) return null;
        const ep = novel.episodes.find((e) => e.id === epId) || novel.episodes[0] || null;
        if (!ep) return null;
        return { novel, ep };
      })
      .filter(Boolean);
    return list;
  }, [lastRead, novelMap]);

  const visibleRecent = useMemo(
    () => (hideAdult ? recentEntries.filter((item) => !item.novel.adult) : recentEntries),
    [recentEntries, hideAdult],
  );
  const hiddenRecentCount = recentEntries.length - visibleRecent.length;

  const favoriteNovels = useMemo(
    () => (favorites || []).map((id) => novelMap.get(id)).filter(Boolean),
    [favorites, novelMap],
  );
  const visibleFavorites = useMemo(
    () => (hideAdult ? favoriteNovels.filter((n) => !n.adult) : favoriteNovels),
    [favoriteNovels, hideAdult],
  );
  const hiddenFavCount = favoriteNovels.length - visibleFavorites.length;

  const removeFavorite = (novelId) => {
    setFavorites((prev) => (prev || []).filter((id) => id !== novelId));
  };

  const handleClearAllHistory = () => {
    if (!window.confirm("최근 읽은 작품과 조회 기록을 모두 지울까요?")) return;
    clearReadingHistory();
  };

  if (!ready) return <main className="min-h-screen bg-background" />;

  return (
    <main className="min-h-screen bg-background text-foreground pb-20">
      <div className="mx-auto max-w-[934px] px-4 py-8 md:px-0 space-y-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-primary mb-1">독자 서재</p>
            <h1 className="text-3xl font-bold font-serif">내 서재</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              이 브라우저에서 최근 읽던 회차를 바로 이어 읽고, 즐겨찾기한 작품을 모아 볼 수 있어요.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-border bg-card px-4 py-2 text-xs font-bold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideAdult}
              onChange={(e) => setPrefs({ ...prefs, hideAdult: e.target.checked })}
              data-testid="library-hide-adult"
              className="accent-[var(--primary)]"
            />
            19금 작품 숨기기
          </label>
        </div>

        {/* 1. 이어 읽기 */}
        <section className="space-y-4" data-testid="library-continue">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-xl font-bold">이어 읽기</h2>
              <span className="text-xs text-muted-foreground">
                {visibleRecent.length}편
                {hiddenRecentCount > 0 ? ` (19금 ${hiddenRecentCount}편 숨김)` : ""}
              </span>
            </div>
            {recentEntries.length > 0 && !declined && (
              <button
                type="button"
                onClick={handleClearAllHistory}
                data-testid="clear-all-history"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-bold text-muted-foreground hover:text-red-500 transition"
              >
                <TrashIcon size={13} /> 전체 기록 지우기
              </button>
            )}
          </div>

          {declined ? (
            <div
              className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 space-y-3"
              data-testid="library-consent-declined"
            >
              <p className="text-sm font-bold">열람 기록 저장이 꺼져 있어요</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                브라우저 저장 동의를 거부해 두어 최근 읽은 회차가 저장되지 않습니다.
                이어 읽기 기능을 쓰려면 운영 정책 페이지에서 저장 동의를 허용으로 바꿀 수 있어요.
              </p>
              <Link
                href="/policy/"
                className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-bold text-background hover:opacity-90 transition"
              >
                운영 정책 · 저장 설정으로 이동 <ArrowRightIcon size={14} />
              </Link>
            </div>
          ) : visibleRecent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground space-y-3">
              <p>
                {hiddenRecentCount > 0
                  ? "최근 읽은 작품이 19금 숨김 필터로 가려져 있어요."
                  : "아직 최근 읽은 작품이 없어요. 작품을 읽으면 마지막으로 본 회차가 여기에 남아요."}
              </p>
              <Link href="/" className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-xs font-bold text-foreground hover:opacity-90">
                작품 둘러보기 <ArrowRightIcon size={14} />
              </Link>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {visibleRecent.map(({ novel, ep }) => (
                <li
                  key={novel.id}
                  className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition hover:border-foreground/30"
                  data-testid="continue-item"
                >
                  <Link href={novelHref(novel)} className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-muted shadow-sm">
                    <Cover novel={novel} showTitle={false} />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1">
                    <TypeBadges novel={novel} />
                    <Link href={novelHref(novel)} className="block font-bold truncate hover:underline">
                      {novel.title}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      마지막 읽은 회차: <span className="font-medium text-foreground">{ep.no}화 {ep.title}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={readHref(novel, ep)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#ffd200] px-3.5 py-1.5 text-xs font-bold text-black hover:opacity-90 transition"
                      >
                        <BookIcon size={13} /> {ep.no}화 이어 읽기
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeLastRead(novel.id)}
                        aria-label={`${novel.title} 이어 읽기 기록 지우기`}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-red-500 transition"
                      >
                        <TrashIcon size={12} /> 기록 지우기
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 2. 즐겨찾기 */}
        <section className="space-y-4" data-testid="library-favorites">
          <div className="flex items-baseline gap-2">
            <h2 className="text-xl font-bold">즐겨찾기한 작품</h2>
            <span className="text-xs text-muted-foreground">
              {visibleFavorites.length}편
              {hiddenFavCount > 0 ? ` (19금 ${hiddenFavCount}편 숨김)` : ""}
            </span>
          </div>

          {visibleFavorites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground space-y-3">
              <p>
                {hiddenFavCount > 0
                  ? "즐겨찾기한 작품이 19금 숨김 필터로 가려져 있어요."
                  : "아직 즐겨찾기한 작품이 없어요. 작품 페이지에서 하트(즐겨찾기)를 눌러 모아 두세요."}
              </p>
              <Link href="/" className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-xs font-bold text-foreground hover:opacity-90">
                인기 작품 보러 가기 <ArrowRightIcon size={14} />
              </Link>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visibleFavorites.map((novel) => {
                const lastEpId = lastRead?.[novel.id];
                const targetEp = (lastEpId && novel.episodes.find((e) => e.id === lastEpId)) || novel.episodes[0];
                return (
                  <li
                    key={novel.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
                    data-testid="favorite-item"
                  >
                    <Link href={novelHref(novel)} className="group relative aspect-[2/3] overflow-hidden bg-muted">
                      <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
                        <Cover novel={novel} showTitle={false} />
                      </div>
                      {novel.adult && (
                        <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-[#ff3b30] text-[10px] font-bold text-white">
                          19
                        </span>
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col gap-1.5 p-3">
                      <TypeBadges novel={novel} />
                      <Link href={novelHref(novel)} className="line-clamp-2 text-sm font-bold leading-snug hover:underline break-keep">
                        {novel.title}
                      </Link>
                      <p className="text-xs text-muted-foreground truncate">
                        {novel.author} · {novel.episodes.length}화
                      </p>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                        {targetEp ? (
                          <Link
                            href={readHref(novel, targetEp)}
                            className="text-xs font-bold text-primary hover:underline"
                          >
                            {lastEpId ? `${targetEp.no}화 이어 읽기` : "1화 읽기"}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">준비 중</span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFavorite(novel.id)}
                          aria-label={`${novel.title} 즐겨찾기 해제`}
                          className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-red-500 transition"
                        >
                          <HeartIcon size={12} className="fill-current text-[#ff3b30]" /> 해제
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
