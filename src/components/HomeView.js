"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Cover from "./Cover";
import { useAllNovels, useLastRead, usePrefs, novelHref, readHref } from "@/lib/store";
import { GENRES, TOP10_IDS } from "@/lib/novels";
import { visibleEpisodes } from "@/lib/schedule.mjs";
import { ArrowLeftIcon, ArrowRightIcon, BookIcon } from "./Icons";

// 조회수: 만 단위로 줄여 보여 준다 (7,336 / 1.2만)
export function shortViews(n) {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1).replace(/\.0$/, "")}억`;
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}만`;
  return n.toLocaleString("en-US");
}

const PREFERRED_GENRE_ORDER = [
  "판타지",
  "로맨스판타지",
  "현대판타지",
  "무협",
  "로맨스",
  "미스터리",
  "라이트노벨",
  "게임",
  "스포츠",
  "대체역사",
  "SF",
];

const GENRE_TABS = [
  ...PREFERRED_GENRE_ORDER.filter((g) => GENRES.includes(g)),
  ...GENRES.filter((g) => g !== "웹소설" && !PREFERRED_GENRE_ORDER.includes(g)),
].map((g) => ({ id: g, label: g }));

const TABS = [
  { id: "hot", label: "⚡ 지금핫한" },
  { id: "rank", label: "실시간 랭킹" },
  { id: "웹소설", label: "웹소설" },
  { id: "웹툰", label: "웹툰" },
  ...GENRE_TABS,
  { id: "단편", label: "단편" },
];

const TOP10_RANK = new Map(TOP10_IDS.map((id, idx) => [id, idx]));

function isShortWork(n) {
  return Boolean(n.genres?.includes("단편") || n.isShort || /단편|모음|메모|끄적/.test(n.title || ""));
}

function matches(n, tab) {
  if (tab === "웹툰") return n.kind === "웹툰";
  if (tab === "웹소설") return n.kind !== "웹툰";
  if (tab === "단편") return isShortWork(n);
  if (tab === "판타지") return Boolean(n.genres?.includes("판타지") || n.genres?.includes("정통판타지"));
  if (tab === "게임") return Boolean(n.genres?.includes("게임") || n.genres?.includes("게임회사"));
  return Boolean(n.genres?.includes(tab));
}

// 왼쪽 위 작은 표시들 (연재 중·완결·새 작품·19금)
function Badges({ novel, rank }) {
  const fresh = novel.source === "writer";
  return (
    <>
      <div className="pointer-events-none absolute left-1 top-1 flex gap-0.5">
        {novel.completed ? (
          <span className="rounded-full bg-black/80 px-1.5 py-px text-[10px] font-bold leading-[14px] text-[#34d399]">완결</span>
        ) : (
          <span className="rounded-full bg-black/80 px-1.5 py-px text-[10px] font-bold leading-[14px] text-[#ffd200]">◷ 연재</span>
        )}
        {(fresh || (rank && rank <= 3)) && (
          <span className="rounded-full bg-[#ff3b30] px-1.5 py-px text-[10px] font-bold leading-[14px] text-white">{fresh ? "NEW" : "UP"}</span>
        )}
      </div>
      {novel.adult && (
        <span className="pointer-events-none absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-[#ff3b30] text-[9px] font-bold text-white">19</span>
      )}
    </>
  );
}

// 그림 위에 제목을 얹은 세로 카드 (152×274 비율)
export function TallCard({ novel, rank, sub }) {
  return (
    <Link href={novelHref(novel)} className="group relative block aspect-[152/274] overflow-hidden rounded-lg bg-muted">
      <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
        <Cover novel={novel} showTitle={false} />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
      <Badges novel={novel} rank={rank} />
      <div className="absolute inset-x-0 bottom-0 px-2 pb-2.5 text-center text-white">
        <p className="line-clamp-2 text-[15px] font-bold leading-5 break-keep [overflow-wrap:anywhere] md:text-base">{novel.title}</p>
        <p className="mt-1 text-[10px] text-white/80">{sub ?? shortViews(novel.views)}</p>
        {rank && (
          <span className="mt-1.5 inline-flex min-w-7 items-center justify-center rounded-full bg-white px-2 text-[11px] font-bold leading-4 text-black">{rank}</span>
        )}
      </div>
    </Link>
  );
}

// 작은 표지 + 아래 제목 (98×140)
function SmallCard({ novel }) {
  return (
    <Link href={novelHref(novel)} className="group block w-[98px] shrink-0 snap-start">
      <div className="relative h-[140px] overflow-hidden rounded-lg bg-muted">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
          <Cover novel={novel} showTitle={false} />
        </div>
        <Badges novel={novel} />
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] leading-[18px] break-keep [overflow-wrap:anywhere]">{novel.title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {novel.kind === "웹툰" ? "웹툰" : novel.completed ? "웹소설 · 완결" : "웹소설"}
      </p>
    </Link>
  );
}

function SectionHead({ title, onMore }) {
  return (
    <div className="mb-3 mt-8 flex items-center justify-between px-1">
      <h2 className="text-base font-bold">{title}</h2>
      {onMore && (
        <button type="button" onClick={onMore} aria-label={`${title} 더 보기`} className="text-foreground/80 hover:text-foreground">
          <ArrowRightIcon size={18} />
        </button>
      )}
    </div>
  );
}

// 6열 줄 (휴대폰에서는 옆으로 넘기기)
function CardRow({ items, ranked }) {
  return (
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-1 overflow-x-auto no-scrollbar px-4 md:mx-0 md:grid md:grid-cols-6 md:overflow-visible md:px-0">
      {items.map((n, i) => (
        <li key={n.id} className="w-[38%] shrink-0 snap-start sm:w-[24%] md:w-auto">
          <TallCard novel={n} rank={ranked ? i + 1 : undefined} />
        </li>
      ))}
    </ul>
  );
}

function CategoryRow({ title, items, onMore }) {
  if (items.length === 0) return null;
  return (
    <>
      <SectionHead title={title} onMore={onMore} />
      <CardRow items={items} />
    </>
  );
}

// 아직 작품이 없는 분류: 무엇을 할 수 있는지 함께 알려 준다
function EmptyTab({ tab, onBrowse }) {
  const toon = tab === "웹툰";
  return (
    <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center" data-testid="home-empty-tab">
      <p className="text-3xl" aria-hidden="true">{toon ? "🎨" : "📚"}</p>
      <p className="mt-3 text-base font-bold">{toon ? "새 웹툰을 준비하고 있어요" : "이 분류의 작품을 준비하고 있어요"}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground break-keep">
        {toon ? "그림이 완성되는 대로 이곳에서 공개할게요. 스튜디오에서 직접 만들어 연재할 수도 있어요." : "그동안 다른 이야기를 먼저 만나 보세요."}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {tab !== "웹소설" && (
          <button type="button" onClick={onBrowse} className="h-10 rounded-full bg-foreground px-5 text-sm font-bold text-background">
            웹소설 보기
          </button>
        )}
        <Link href="/studio/" className="flex h-10 items-center rounded-full border border-border px-5 text-sm font-bold hover:border-foreground/40">
          {toon ? "웹툰 만들기" : "직접 연재하기"}
        </Link>
      </div>
    </div>
  );
}

function Hero({ items }) {
  const track = useRef(null);
  const step = (dir) => {
    const el = track.current;
    if (!el) return;
    const w = el.firstElementChild?.getBoundingClientRect().width || el.clientWidth;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    if (dir > 0 && atEnd) el.scrollTo({ left: 0, behavior: "smooth" });
    else el.scrollBy({ left: dir * (w + 6), behavior: "smooth" });
  };
  useEffect(() => {
    const t = setInterval(() => step(1), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative">
      <div ref={track} className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto no-scrollbar scroll-smooth">
        {items.map((n, i) => (
          <Link
            key={n.id}
            href={novelHref(n)}
            className="group relative aspect-square w-full shrink-0 snap-start overflow-hidden rounded-2xl bg-muted md:aspect-[464/460] md:w-[calc(50%-3px)]"
          >
            <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105">
              <Cover novel={n} showTitle={false} />
            </div>
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute right-4 top-4 rounded-full bg-black/40 px-2 py-0.5 text-[11px] text-white">
              {i + 1} / {items.length}
            </span>
            <div className="absolute inset-x-0 bottom-0 p-6 text-white">
              <p className="mb-1 text-xs font-bold text-[#ffd200]">{n.kind === "웹툰" ? "웹툰" : "웹소설"} · {n.genres[0] || "추천"}</p>
              <p className="text-2xl font-black leading-tight break-keep">{n.title}</p>
              <p className="mt-2 line-clamp-2 text-sm text-white/85">{n.synopsis.replace(/\n/g, " ")}</p>
            </div>
          </Link>
        ))}
      </div>
      <button
        type="button"
        onClick={() => step(-1)}
        aria-label="이전 배너"
        className="absolute left-6 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/80 text-white md:grid"
      >
        <ArrowLeftIcon size={18} />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        aria-label="다음 배너"
        className="absolute right-6 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/80 text-white md:grid"
      >
        <ArrowRightIcon size={18} />
      </button>
    </div>
  );
}

function Banner({ href, title, sub, tone, icon }) {
  return (
    <Link
      href={href}
      className={`mt-2 flex h-16 items-center justify-between rounded-lg px-4 text-white transition-opacity hover:opacity-90 ${tone}`}
    >
      <span>
        <span className="block text-sm font-bold">{title}</span>
        <span className="block text-xs text-white/70">{sub}</span>
      </span>
      <span className="text-3xl">{icon}</span>
    </Link>
  );
}

export default function HomeView() {
  const { all } = useAllNovels();
  const [prefs, setPrefs] = usePrefs();
  const [lastRead] = useLastRead();
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") || "hot";
  const setTab = (id) => router.replace(id === "hot" ? "/" : `/?tab=${encodeURIComponent(id)}`, { scroll: false });
  const hideAdult = !!prefs.hideAdult;

  const visibleAll = useMemo(() => {
    const now = Date.now();
    return all
      .filter((n) => (!hideAdult || !n.adult))
      .map((n) => {
        const rawEps = n.episodes || [];
        const visEps = visibleEpisodes(n, now);
        if (rawEps.length > 0 && visEps.length === 0) return null;
        return visEps.length === rawEps.length ? n : { ...n, episodes: visEps };
      })
      .filter(Boolean);
  }, [all, hideAdult]);

  const byViews = useMemo(
    () =>
      [...visibleAll].sort((a, b) => {
        if (b.views !== a.views) return b.views - a.views;
        const ra = TOP10_RANK.has(a.id) ? TOP10_RANK.get(a.id) : Number.MAX_SAFE_INTEGER;
        const rb = TOP10_RANK.has(b.id) ? TOP10_RANK.get(b.id) : Number.MAX_SAFE_INTEGER;
        return ra - rb;
      }),
    [visibleAll],
  );

  // TOP10_IDS 큐레이션 기반 웹소설 인기 TOP 10 (내 연재작과 공식 연재작 결합)
  const curatedTopNovels = useMemo(() => {
    const byId = new Map(visibleAll.map((n) => [n.id, n]));
    const picked = TOP10_IDS.map((id) => byId.get(id)).filter(Boolean);
    const seen = new Set(picked.map((n) => n.id));
    const extras = byViews.filter((n) => n.kind !== "웹툰" && !seen.has(n.id));
    return [...picked, ...extras].sort((a, b) => {
      if (b.views !== a.views) return b.views - a.views;
      const ra = TOP10_RANK.has(a.id) ? TOP10_RANK.get(a.id) : Number.MAX_SAFE_INTEGER;
      const rb = TOP10_RANK.has(b.id) ? TOP10_RANK.get(b.id) : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }, [visibleAll, byViews]);

  const recentReads = useMemo(() => {
    const byId = new Map(visibleAll.map((n) => [n.id, n]));
    return Object.entries(lastRead || {})
      .reverse()
      .map(([novelId, epId]) => {
        const novel = byId.get(novelId);
        if (!novel) return null;
        const ep = novel.episodes.find((e) => e.id === epId) || novel.episodes[0];
        return ep ? { novel, ep } : null;
      })
      .filter(Boolean)
      .slice(0, 4);
  }, [lastRead, visibleAll]);
  // 추천 줄에는 분류에 맞는 작품만 싣고, 맞는 작품이 없으면 줄을 통째로 숨긴다
  const pick = (f, n = 6) => byViews.filter(f).slice(0, n);
  const hasToons = byViews.some((n) => n.kind === "웹툰");
  const rows = {
    fantasy: pick((n) => matches(n, "판타지")),
    romance: pick((n) => n.genres.includes("로맨스판타지") || n.genres.includes("로맨스")),
    modern: pick((n) => n.genres.includes("현대판타지")),
    extra: pick((n) => n.kind === "웹툰" || matches(n, "단편")),
  };
  const filtered = tab === "hot" || tab === "rank" ? byViews : byViews.filter((n) => matches(n, tab));

  return (
    <main className="min-h-screen bg-background pb-20 text-foreground">
      <h1 className="sr-only">Novels&amp;Toons - 직접 쓰고 연재하는 나만의 AI 소설·웹툰</h1>
      <div className="mx-auto max-w-[934px] px-4 md:px-0">
        <div className="flex items-center gap-2 py-1.5">
          <ul className="-mx-4 flex flex-1 gap-1.5 overflow-x-auto no-scrollbar px-4 md:mx-0 md:px-0" data-testid="home-tabs">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setTab(t.id)}
                  data-testid={`home-tab-${t.id}`}
                  aria-pressed={tab === t.id}
                  className={`h-9 whitespace-nowrap rounded-full px-4 text-[13px] transition-colors ${
                    tab === t.id ? "bg-foreground font-bold text-background" : "border border-border bg-background text-foreground hover:border-foreground/40"
                  }`}
                >
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setPrefs({ ...prefs, hideAdult: !hideAdult })}
            aria-pressed={hideAdult}
            data-testid="toggle-hide-adult"
            className={`h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors ${
              hideAdult
                ? "bg-[#ff3b30] text-white"
                : "border border-border bg-background text-muted-foreground hover:text-foreground"
            }`}
          >
            {hideAdult ? "19금 숨김 중" : "19금 숨기기"}
          </button>
        </div>

        {recentReads.length > 0 && (
          <section className="mt-5 rounded-2xl border border-border bg-card p-4" data-testid="home-continue-reading">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookIcon size={16} className="text-primary" />
                <h2 className="text-sm font-bold">최근 읽던 작품 이어 읽기</h2>
              </div>
              <Link href="/library/" className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground">
                내 서재 <ArrowRightIcon size={13} />
              </Link>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {recentReads.map(({ novel, ep }) => (
                <li key={novel.id}>
                  <Link
                    href={readHref(novel, ep)}
                    className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5 transition hover:border-foreground/40"
                  >
                    <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-muted">
                      <Cover novel={novel} showTitle={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{novel.title}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {ep.no}화 {ep.title}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ffd200] px-2.5 py-1 text-[11px] font-bold text-black">이어 읽기</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "hot" ? (
          <>
            <Link href="/studio/" className="mt-8 mb-3 flex h-11 items-center justify-between rounded-lg bg-muted px-3 text-[13px] font-bold">
              <span>✍️ 집필실에서 쓴 이야기를 바로 연재해 보세요</span>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-foreground text-background">
                <ArrowRightIcon size={14} />
              </span>
            </Link>
            <Hero items={byViews.slice(0, 6)} />
            {byViews.length >= 12 && (
              <div className="mt-1">
                <CardRow items={byViews.slice(6, 12)} />
              </div>
            )}

            <SectionHead title="실시간 랭킹" onMore={() => setTab("rank")} />
            <ul className="-mx-4 flex snap-x scroll-px-4 gap-1 overflow-x-auto no-scrollbar px-4 md:mx-0 md:px-0">
              {byViews.slice(0, 12).map((n) => (
                <li key={n.id}>
                  <SmallCard novel={n} />
                </li>
              ))}
            </ul>
            <Banner href="/studio/" title="작가 스튜디오" sub="집필실 원고를 불러와 한 번에 연재해요" tone="bg-[#131313]" icon="🖋️" />

            <SectionHead title="웹소설 인기 TOP 10" onMore={() => setTab("웹소설")} />
            <CardRow items={curatedTopNovels.slice(0, 6)} ranked />
            <CategoryRow title="추천 판타지 웹소설" items={rows.fantasy} onMore={() => setTab("판타지")} />
            <Banner href="/spell/" title="맞춤법 검사기" sub="원고를 붙여 넣으면 틀린 표기와 띄어쓰기를 바로 고쳐 줘요" tone="bg-[#e13000]" icon="✏️" />
            <CategoryRow title="추천 로맨스 · 로맨스판타지" items={rows.romance} onMore={() => setTab("로맨스")} />
            <CategoryRow title="추천 현대판타지" items={rows.modern} onMore={() => setTab("현대판타지")} />
            <CategoryRow
              title={hasToons ? "웹툰 · 단편 모음" : "단편 모음"}
              items={rows.extra}
              onMore={() => setTab(hasToons ? "웹툰" : "단편")}
            />
          </>
        ) : (
          <>
            <SectionHead title={tab === "rank" ? "실시간 랭킹" : `${TABS.find((t) => t.id === tab)?.label || tab} 작품`} />
            {filtered.length === 0 ? (
              <EmptyTab tab={tab} onBrowse={() => setTab("웹소설")} />
            ) : (
              <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-6" data-testid="home-filtered-grid">
                {filtered.map((n, i) => (
                  <li key={n.id}>
                    <TallCard novel={n} rank={tab === "rank" ? i + 1 : undefined} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  );
}
