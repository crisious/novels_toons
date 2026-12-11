"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import Cover, { TypeBadges } from "./Cover";
import { GENRES } from "@/lib/novels";
import { useAllNovels, novelHref } from "@/lib/store";
import { PenIcon } from "./Icons";

function TopCard({ novel, rank }) {
  return (
    <Link className="snap-start shrink-0 group flex flex-col w-[160px] md:w-[200px]" href={novelHref(novel)}>
      <div className="relative h-[240px] md:h-[300px] rounded-lg overflow-hidden shadow-md mb-2.5">
        <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105">
          <Cover novel={novel} />
        </div>
      </div>
      <div className="px-1 min-h-[20px] mb-1">
        <TypeBadges novel={novel} />
      </div>
      <div className="px-1 flex items-start gap-1.5">
        <span
          className={`text-2xl font-black leading-none shrink-0 select-none ${
            rank <= 3 ? "text-primary" : "text-muted-foreground/30"
          }`}
        >
          {rank}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="text-[15px] md:text-base font-bold leading-[1.15] md:leading-6 tracking-[-0.01em] line-clamp-2 text-foreground group-hover:text-primary transition-colors">
            {novel.title}
          </h3>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">{novel.author}</p>
          <div className="flex flex-wrap items-center gap-0.5 pt-0.5">
            {novel.genres.map((g) => (
              <span
                key={g}
                className="rounded bg-primary/10 px-1.5 py-px text-[10px] font-medium leading-none tracking-[-0.01em] text-primary"
              >
                {g}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

export function GridCard({ novel }) {
  return (
    <div>
      <Link
        className="group flex flex-col h-full rounded-lg overflow-hidden border border-border bg-card shadow-sm hover:shadow-md hover:border-primary/50 transition-all"
        href={novelHref(novel)}
      >
        <div className="relative aspect-[2/3] w-full bg-muted overflow-hidden">
          <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105">
            <Cover novel={novel} />
          </div>
        </div>
        <div className="p-3 flex flex-col flex-1">
          <div className="min-h-[20px] mb-1">
            <TypeBadges novel={novel} />
          </div>
          <h3 className="font-bold text-sm md:text-base leading-tight md:leading-6 group-hover:text-primary transition-colors line-clamp-2 mb-1">
            {novel.title}
          </h3>
          <div className="mt-auto pt-2">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground truncate">{novel.author}</p>
              <p className="text-[10px] text-muted-foreground opacity-60 shrink-0">조회 {novel.views.toLocaleString("en-US")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {novel.genres.map((g) => (
                <span key={g} className="bg-primary/10 text-primary text-[10px] font-medium px-1.5 py-0.5 rounded">
                  {g}
                </span>
              ))}
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
}

export default function HomeView() {
  const { all } = useAllNovels();
  const [genre, setGenre] = useState("전체");
  const top = useMemo(() => [...all].sort((a, b) => b.views - a.views).slice(0, 10), [all]);
  const shown = genre === "전체" ? all : all.filter((n) => n.genres.includes(genre));

  return (
    <main className="min-h-screen pb-20 bg-background text-foreground transition-colors duration-300">
      <section className="py-8">
        <h2 className="text-2xl font-bold mb-6 px-4 md:px-8 flex items-center gap-2">
          <span className="text-red-500 text-lg">●</span> 인기 TOP 10
        </h2>
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-6 px-4 md:px-8 pb-8 no-scrollbar" style={{ scrollBehavior: "smooth" }}>
          {top.map((n, i) => (
            <TopCard key={n.id} novel={n} rank={i + 1} />
          ))}
        </div>
      </section>

      <div className="container mx-auto px-4 mt-8">
        <div className="w-full flex flex-col items-center justify-center my-8">
          <div className="text-xs text-muted-foreground mb-1 uppercase tracking-widest opacity-50">Notice</div>
          <Link
            href="/studio/"
            className="group w-full bg-muted/30 border border-dashed border-border flex flex-col md:flex-row items-center justify-center gap-2 md:gap-3 text-muted-foreground p-4 min-h-[100px] md:min-h-[250px] relative overflow-hidden hover:border-primary/60 transition-colors text-center"
          >
            <PenIcon size={16} className="text-primary" />
            <span className="font-medium">집필실에서 쓰고, 여기서 바로 연재하세요</span>
            <span className="text-xs opacity-50 group-hover:opacity-100 group-hover:text-primary transition">(작가 스튜디오 열기)</span>
          </Link>
        </div>
      </div>

      <section className="px-4 md:px-8 py-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold">작품 탐색</h2>
          <div className="flex overflow-x-auto no-scrollbar gap-2 pb-2 md:pb-0">
            {["전체", ...GENRES].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                  genre === g ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">‘{genre}’ 장르 작품이 아직 없어요.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
            {shown.map((n) => (
              <GridCard key={n.id} novel={n} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
