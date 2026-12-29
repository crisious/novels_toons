"use client";
import Link from "next/link";
import { useState } from "react";
import Cover, { KindBadge } from "./Cover";
import ToonImage from "./ToonImage";
import AdultGate, { useAdultAccess } from "./AdultGate";
import { ArrowLeftIcon, EyeIcon, HeartIcon } from "./Icons";
import { KEYS, useFavorites, useStored, useViews, readHref } from "@/lib/store";
import { visibleEpisodes } from "@/lib/schedule.mjs";

export default function NovelView({ novel }) {
  const [favs, setFavs] = useFavorites();
  const [views] = useViews();
  const [lastRead] = useStored(KEYS.lastRead, {});
  const [desc, setDesc] = useState(false);
  const [rangeStart, setRangeStart] = useState(0); // 0 = 전체, 그 외 = 1, 11, 21...
  const { verified, checked, confirm } = useAdultAccess(Boolean(novel.adult));

  if (novel.adult && !checked) return <main className="min-h-screen bg-background" />;
  if (novel.adult && !verified) return <AdultGate title={novel.title} onConfirm={confirm} />;

  const fav = favs.includes(novel.id);
  const totalViews = (novel.views || 0) + (views[novel.id] || 0);
  const epViews = (ep) => (ep.views || 0) + (views[ep.id] || 0);
  const eps = visibleEpisodes(novel, Date.now());
  const rangeSize = 10;
  const ranges = [];
  if (eps.length > 20) {
    for (let s = 1; s <= eps.length; s += rangeSize) {
      ranges.push({ start: s, end: Math.min(eps.length, s + rangeSize - 1) });
    }
  }
  const rangedEps =
    rangeStart > 0 ? eps.filter((e) => e.no >= rangeStart && e.no < rangeStart + rangeSize) : eps;
  const shownEps = desc ? [...rangedEps].reverse() : rangedEps;
  const last = lastRead[novel.id] && eps.find((e) => e.id === lastRead[novel.id]);
  const first = last || eps[0];

  const genres = novel.genres || [];
  return (
    <main className="min-h-screen bg-background text-foreground pb-20">
      {/* 위: 흐린 표지 배경 위에 표지 카드와 작품 정보 */}
      <section className="relative overflow-hidden bg-[#131313] text-white">
        <div className="absolute inset-0 scale-110 opacity-50 blur-2xl">
          <Cover novel={novel} showTitle={false} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 to-black/70" />
        <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-6 px-4 py-10 md:flex-row md:items-end md:gap-8 md:px-0">
          <div className="relative aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-xl shadow-[0_22px_50px_rgba(0,0,0,0.65)] ring-1 ring-white/20 md:w-[208px]">
            <Cover novel={novel} showTitle={false} />
          </div>
          <div className="min-w-0 flex-1 text-center md:text-left">
            <div className="mb-2 flex flex-wrap justify-center gap-1 md:justify-start">
              <KindBadge kind={novel.kind} />
              {novel.completed && <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">완결</span>}
              {novel.adult && <span className="rounded-full bg-[#ff3b30] px-2 py-0.5 text-[10px] font-bold">19금</span>}
              {novel.source === "writer" && novel.draftId != null && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">집필실 연재</span>}
              {novel.aiAssisted && <span className="rounded-full bg-[#ffd200] px-2 py-0.5 text-[10px] font-bold text-black">AI 협업</span>}
            </div>
            <h1 className="text-3xl font-black leading-tight break-keep md:text-5xl">{novel.title}</h1>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-white/80 md:justify-start">
              <p className="font-medium text-white">{novel.author}</p>
              <span className="opacity-50">·</span>
              {totalViews > 0 && (
                <>
                  <span className="flex items-center gap-1" data-testid="novel-views">
                    <EyeIcon size={15} />
                    {totalViews.toLocaleString("en-US")}회 조회
                  </span>
                  <span className="opacity-50">·</span>
                </>
              )}
              <span>{novel.completed ? `총 ${eps.length}화 완결` : `${eps.length}화`}</span>
            </div>
            {genres.length > 0 && <p className="mt-1 text-xs text-white/60">{genres.slice(0, 4).join(" · ")}</p>}
            <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
              {first ? (
                <Link
                  href={readHref(novel, first)}
                  className="flex h-12 items-center justify-center gap-2 rounded-lg bg-[#ffd200] px-8 font-bold text-black transition hover:opacity-90"
                >
                  {last ? `이어 읽기 (${last.no}회)` : "첫 회차 읽기"}
                </Link>
              ) : (
                <span className="flex h-12 items-center rounded-lg bg-white/20 px-8 font-bold">준비 중</span>
              )}
              <button
                type="button"
                onClick={() => setFavs(fav ? favs.filter((x) => x !== novel.id) : [...favs, novel.id])}
                className={`flex h-12 items-center justify-center gap-2 rounded-lg border px-6 font-bold transition ${
                  fav ? "border-white bg-white text-black" : "border-white/40 text-white hover:border-white"
                }`}
                aria-pressed={fav}
              >
                <HeartIcon size={18} className={fav ? "fill-current text-[#ff3b30]" : ""} />
                즐겨찾기
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-10 md:px-0">
        {novel.synopsis && (
          <section className="mb-12">
            <h2 className="mb-3 text-xl font-bold">줄거리</h2>
            <p className="whitespace-pre-wrap text-lg leading-relaxed text-foreground/80 md:text-[20px]">{novel.synopsis}</p>
          </section>
        )}
        <section>
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <h2 className="text-xl font-bold">회차 목록</h2>
              <span className="text-sm font-medium text-muted-foreground">총 {eps.length}화</span>
            </div>
            <div className="flex items-center gap-3">
              {eps.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDesc((d) => !d)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  {desc ? "1화부터 보기" : "최신화부터 보기"}
                </button>
              )}
              <Link href="/" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ArrowLeftIcon size={12} /> 작품 목록
              </Link>
            </div>
          </div>
          {ranges.length > 0 && (
            <div
              className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar md:flex-wrap md:overflow-visible"
              role="tablist"
              aria-label="회차 구간 선택"
              data-testid="episode-range-tabs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rangeStart === 0}
                onClick={() => setRangeStart(0)}
                className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                  rangeStart === 0
                    ? "bg-foreground text-background"
                    : "border border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                }`}
              >
                전체 ({eps.length})
              </button>
              {ranges.map((r) => (
                <button
                  key={r.start}
                  type="button"
                  role="tab"
                  aria-selected={rangeStart === r.start}
                  onClick={() => setRangeStart(r.start)}
                  className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                    rangeStart === r.start
                      ? "bg-foreground text-background"
                      : "border border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  }`}
                >
                  {r.start}~{r.end}화
                </button>
              ))}
            </div>
          )}
          {eps.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">아직 올라온 회차가 없어요.</p>
          ) : (
            <ul className="space-y-3">
              {shownEps.map((ep) => (
                <li key={ep.id}>
                  <Link
                    href={readHref(novel, ep)}
                    className="group flex items-center justify-between gap-3 sm:gap-4 rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5 transition-colors hover:border-foreground/30 hover:bg-muted/40"
                  >
                    {ep.images?.[0] && (
                      <div className="relative h-[52px] w-[68px] shrink-0 overflow-hidden rounded sm:h-[56px] sm:w-[76px]">
                        <ToonImage src={ep.images[0]} alt="" className="h-full object-cover" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-primary">
                        {ep.no}화
                        {ep.label ? <span className="ml-1.5 font-normal text-muted-foreground">{ep.label}</span> : null}
                        {ep.ai ? <span className="ml-1.5 rounded bg-[#ffd200] px-1 text-[10px] font-bold text-black align-middle">AI</span> : null}
                      </p>
                      <h3 className="mt-1 text-base sm:text-lg font-bold group-hover:underline break-keep">
                        {ep.title}
                      </h3>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                      {ep.charCount ? <span className="hidden sm:inline">약 {ep.charCount.toLocaleString("en-US")}자</span> : null}
                      {ep.images?.length ? <span className="hidden sm:inline">{ep.images.length}컷</span> : null}
                      {epViews(ep) > 0 && (
                        <span className="flex items-center gap-1" data-testid="episode-views">
                          <EyeIcon size={13} />
                          {epViews(ep).toLocaleString("en-US")}
                        </span>
                      )}
                      <span className="hidden sm:inline">{ep.date}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
