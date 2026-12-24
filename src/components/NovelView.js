"use client";
import Link from "next/link";
import Cover, { KindBadge } from "./Cover";
import ToonImage from "./ToonImage";
import { ArrowLeftIcon, EyeIcon, HeartIcon } from "./Icons";
import { useFavorites, useStored, useViews, readHref } from "@/lib/store";

export default function NovelView({ novel }) {
  const [favs, setFavs] = useFavorites();
  const [views] = useViews();
  const [lastRead] = useStored("mn_last_read", {});
  const fav = favs.includes(novel.id);
  const totalViews = (novel.views || 0) + (views[novel.id] || 0);
  const eps = novel.episodes;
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
        <div className="relative mx-auto flex max-w-[934px] flex-col items-center gap-6 px-4 py-10 md:flex-row md:items-end md:gap-8 md:px-0">
          <div className="relative aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-lg shadow-2xl md:w-[200px]">
            <Cover novel={novel} showTitle={false} />
          </div>
          <div className="min-w-0 flex-1 text-center md:text-left">
            <div className="mb-2 flex flex-wrap justify-center gap-1 md:justify-start">
              <KindBadge kind={novel.kind} />
              {novel.adult && <span className="rounded-full bg-[#ff3b30] px-2 py-0.5 text-[10px] font-bold">19금</span>}
              {novel.source === "writer" && novel.draftId != null && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">집필실 연재</span>}
              {novel.aiAssisted && <span className="rounded-full bg-[#ffd200] px-2 py-0.5 text-[10px] font-bold text-black">AI 협업</span>}
            </div>
            <h1 className="text-3xl font-black leading-tight break-keep md:text-4xl">{novel.title}</h1>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-white/80 md:justify-start">
              <p className="font-medium text-white">{novel.author}</p>
              <span className="opacity-50">·</span>
              <span className="flex items-center gap-1">
                <EyeIcon size={15} />
                {totalViews.toLocaleString("en-US")}회 조회
              </span>
              <span className="opacity-50">·</span>
              <span>{eps.length}화</span>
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

      <div className="mx-auto max-w-[934px] px-4 py-8 md:px-0">
        {novel.synopsis && (
          <section className="mb-10">
            <h2 className="mb-3 text-base font-bold">작품 소개</h2>
            <p className="whitespace-pre-wrap rounded-lg bg-muted px-5 py-4 text-[15px] leading-relaxed text-foreground/80">{novel.synopsis}</p>
          </section>
        )}
        <section>
          <div className="mb-2 flex items-end justify-between">
            <h2 className="text-base font-bold">
              전체 <span className="text-muted-foreground">{eps.length}</span>
            </h2>
            <Link href="/" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeftIcon size={12} /> 작품 목록
            </Link>
          </div>
          {eps.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">아직 올라온 회차가 없어요.</p>
          ) : (
            <ul className="border-t border-foreground/80">
              {eps.map((ep) => (
                <li key={ep.id} className="border-b border-border">
                  <Link href={readHref(novel, ep)} className="group flex items-center gap-4 py-3.5 transition-colors hover:bg-muted/60">
                    <div className="relative hidden h-[54px] w-[72px] shrink-0 overflow-hidden rounded sm:block">
                      {ep.images?.[0] ? (
                        <div className="absolute inset-0 overflow-hidden">
                          <ToonImage src={ep.images[0]} alt="" className="h-full object-cover" />
                        </div>
                      ) : (
                        <Cover novel={novel} showTitle={false} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15px] font-bold group-hover:underline">
                        {ep.title}
                        {ep.label ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{ep.label}</span> : null}
                        {ep.ai ? <span className="ml-1.5 rounded bg-[#ffd200] px-1 text-[10px] font-bold text-black align-middle">AI</span> : null}
                      </h3>
                      <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{ep.no}화</span>
                        <span>{ep.date}</span>
                        <span className="flex items-center gap-0.5">
                          <EyeIcon size={12} />
                          {(ep.views + (views[ep.id] || 0)).toLocaleString("en-US")}
                        </span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-bold">무료</span>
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
