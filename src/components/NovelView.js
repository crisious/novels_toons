"use client";
import Link from "next/link";
import Cover, { KindBadge } from "./Cover";
import ThemeToggle from "./ThemeToggle";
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

  return (
    <main className="min-h-screen bg-background text-foreground pb-20">
      <header className="fixed top-0 left-0 right-0 z-50 p-4 flex justify-between items-center pointer-events-none">
        <Link
          href="/"
          aria-label="첫 화면으로"
          className="pointer-events-auto inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/30 backdrop-blur-md text-white hover:bg-black/50 transition"
        >
          <ArrowLeftIcon size={24} />
        </Link>
        <div className="pointer-events-auto rounded-full bg-black/30 backdrop-blur-md p-1">
          <ThemeToggle />
        </div>
      </header>

      <div className="relative h-[60vh] w-full overflow-hidden">
        <div className="absolute inset-0 transition-transform duration-500 hover:scale-105">
          <Cover novel={novel} showTitle={false} />
        </div>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(to top, var(--background) 0%, color-mix(in srgb, var(--background) 30%, transparent) 50%, transparent 100%), linear-gradient(rgba(0,0,0,0.2), rgba(0,0,0,0.2))",
          }}
        />
        <div className="absolute bottom-0 left-0 right-0 p-8">
          <h1 className="text-4xl md:text-5xl font-bold mb-2 text-foreground drop-shadow-lg break-keep">{novel.title}</h1>
          <div className="flex flex-wrap gap-1 mb-3">
            <KindBadge kind={novel.kind} />
            {novel.adult && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm bg-primary/15 text-primary">19금</span>
            )}
            {novel.source === "writer" && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm bg-primary/15 text-primary">집필실 연재</span>
            )}
            {novel.aiAssisted && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm bg-amber-500/15 text-amber-700 dark:text-amber-300">AI 협업</span>
            )}
          </div>
          <div className="flex items-center gap-4 text-white/90">
            <p className="text-xl font-medium">{novel.author}</p>
            <span className="opacity-60">•</span>
            <span className="flex items-center gap-1.5 text-sm opacity-80">
              <EyeIcon size={18} />
              {totalViews.toLocaleString("en-US")}회 조회
            </span>
          </div>
          <div className="flex flex-wrap gap-4 mt-4">
            {first ? (
              <Link
                href={readHref(novel, first)}
                className="px-8 py-3 bg-primary text-primary-foreground rounded-full font-bold shadow-lg hover:opacity-90 transition flex items-center justify-center gap-2"
              >
                {last ? `이어 읽기 (${last.no}회)` : "첫 회차 읽기"}
              </Link>
            ) : (
              <span className="px-8 py-3 bg-muted text-muted-foreground rounded-full font-bold shadow-lg">준비 중</span>
            )}
            <button
              type="button"
              onClick={() => setFavs(fav ? favs.filter((x) => x !== novel.id) : [...favs, novel.id])}
              className={`px-8 py-3 rounded-full font-bold shadow-lg transition flex items-center justify-center gap-2 ${
                fav ? "bg-primary/10 text-primary" : "bg-transparent text-foreground hover:bg-muted/60"
              }`}
              aria-pressed={fav}
            >
              <HeartIcon size={18} className={fav ? "fill-current" : ""} />
              즐겨찾기
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-8 py-8">
        {novel.synopsis && (
          <section className="mb-12">
            <h2 className="text-xl font-bold mb-4 border-l-4 border-primary pl-4">줄거리</h2>
            <p className="text-lg leading-relaxed text-muted-foreground whitespace-pre-wrap">{novel.synopsis}</p>
          </section>
        )}
        <section>
          <h2 className="text-xl font-bold mb-6 border-l-4 border-primary pl-4">회차 목록</h2>
          {eps.length === 0 ? (
            <p className="text-muted-foreground">아직 올라온 회차가 없어요.</p>
          ) : (
            <div className="space-y-4">
              {eps.map((ep) => (
                <Link
                  key={ep.id}
                  href={readHref(novel, ep)}
                  className="p-6 rounded-xl bg-card border border-border shadow-sm hover:border-primary transition group block"
                >
                  <div className="flex justify-between items-center">
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-primary mb-1">
                        {ep.no}회{ep.label ? ` · ${ep.label}` : ""}
                      </span>
                      <h3 className="font-bold text-lg group-hover:text-primary transition-colors">{ep.title}</h3>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground shrink-0">
                      <span className="flex items-center gap-1">
                        <EyeIcon size={14} />
                        {(ep.views + (views[ep.id] || 0)).toLocaleString("en-US")}
                      </span>
                      <span>{ep.date}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
