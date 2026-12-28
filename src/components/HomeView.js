"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Cover from "./Cover";
import { useAllNovels, useLastRead, usePrefs, useViews, novelHref, readHref } from "@/lib/store";
import { GENRES, FEATURED_IDS } from "@/lib/novels";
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
  { id: "home", label: "추천" },
  { id: "most-read", label: "내가 많이 읽은" },
  { id: "웹소설", label: "웹소설" },
  { id: "웹툰", label: "웹툰" },
  ...GENRE_TABS,
  { id: "단편", label: "단편" },
];

const FEATURED_ORDER = new Map(FEATURED_IDS.map((id, idx) => [id, idx]));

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

// 왼쪽 위 카카오페이지 스타일 미니 뱃지 (연재·완결·MY·19금 — 표지 이미지와 중복되지 않게 UI 오버레이에만 배치)
function Badges({ novel }) {
  return (
    <>
      <div className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1">
        {novel.completed ? (
          <span className="rounded-[5px] bg-black/75 px-1.5 py-[2px] text-[10px] font-extrabold leading-none tracking-[-0.02em] text-white/95 backdrop-blur-sm ring-1 ring-white/15">
            완결
          </span>
        ) : (
          <span className="rounded-[5px] bg-[#ffd200] px-1.5 py-[2px] text-[10px] font-black leading-none tracking-[-0.02em] text-black shadow-sm">
            연재
          </span>
        )}
        {novel.source === "writer" && (
          <span className="rounded-[5px] bg-[#ff3b30] px-1.5 py-[2px] text-[10px] font-extrabold leading-none text-white shadow-sm">
            MY
          </span>
        )}
      </div>
      {novel.adult && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 grid h-[18px] w-[18px] place-items-center rounded-[5px] bg-[#ff3b30] text-[9px] font-black text-white shadow-sm ring-1 ring-black/20">
          19
        </span>
      )}
    </>
  );
}

// 2:3 카카오페이지 스타일 풀블리드 웹소설 표지 카드 + 하단 제목/메타
export function TallCard({ novel, sub }) {
  const note = sub ?? (novel.views > 0 ? shortViews(novel.views) : novel.author);
  return (
    <Link href={novelHref(novel)} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted shadow-sm ring-1 ring-black/8 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:shadow-lg dark:ring-white/12">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.03]">
          <Cover novel={novel} showTitle={false} />
        </div>
        <Badges novel={novel} />
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-[18px] break-keep [overflow-wrap:anywhere] group-hover:underline md:text-sm">
        {novel.title}
      </p>
      {note && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{note}</p>}
    </Link>
  );
}

// 작은 표지 + 아래 제목 (98×147, 2:3 북커버 비율 유지)
function SmallCard({ novel }) {
  return (
    <Link href={novelHref(novel)} className="group block w-[98px] shrink-0 snap-start md:w-full">
      <div className="relative h-[147px] overflow-hidden rounded-xl bg-muted shadow-sm ring-1 ring-black/8 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:shadow-md dark:ring-white/12 md:h-auto md:aspect-[2/3]">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.03]">
          <Cover novel={novel} showTitle={false} />
        </div>
        <Badges novel={novel} />
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] font-semibold leading-[18px] break-keep [overflow-wrap:anywhere] group-hover:underline lg:text-[12px] lg:leading-[17px]">{novel.title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground lg:text-[11px]">
        {novel.kind === "웹툰"
          ? novel.completed
            ? `웹툰 · ${novel.episodes?.length || 0}화 완결`
            : "웹툰"
          : novel.completed
            ? "웹소설 · 완결"
            : "웹소설"}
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
function CardRow({ items }) {
  return (
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto no-scrollbar px-4 md:mx-0 md:grid md:grid-cols-6 md:gap-3 md:overflow-visible md:px-0">
      {items.map((n) => (
        <li key={n.id} className="w-[38%] shrink-0 snap-start sm:w-[24%] md:w-auto">
          <TallCard novel={n} />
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

// 보여 줄 작품이 없는 분류: 무엇을 할 수 있는지 함께 알려 준다
function EmptyTab({ tab, onBrowse }) {
  const toon = tab === "웹툰";
  const mostRead = tab === "most-read";
  const [icon, title, body] = toon
    ? ["🎨", "새 웹툰을 준비하고 있어요", "그림이 완성되는 대로 이곳에서 공개할게요. 스튜디오에서 직접 만들어 연재할 수도 있어요."]
    : mostRead
      ? ["📖", "아직 읽은 기록이 없어요", "작품을 읽으면 이 브라우저에서 많이 읽은 순서대로 모아 드려요."]
      : ["📚", "이 분류의 작품을 준비하고 있어요", "그동안 다른 이야기를 먼저 만나 보세요."];
  return (
    <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center" data-testid="home-empty-tab">
      <p className="text-3xl" aria-hidden="true">{icon}</p>
      <p className="mt-3 text-base font-bold">{title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground break-keep">{body}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {tab !== "웹소설" && (
          <button type="button" onClick={onBrowse} className="h-10 rounded-full bg-foreground px-5 text-sm font-bold text-background">
            웹소설 보기
          </button>
        )}
        {!mostRead && (
          <Link href="/studio/" className="flex h-10 items-center rounded-full border border-border px-5 text-sm font-bold hover:border-foreground/40">
            {toon ? "웹툰 만들기" : "직접 연재하기"}
          </Link>
        )}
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
            className="group relative flex aspect-square w-full shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl bg-[#11131a] p-5 text-white md:aspect-[464/460] md:w-[calc(50%-3px)] md:p-6"
          >
            <div className="pointer-events-none absolute inset-0 scale-110 opacity-45 blur-2xl">
              <Cover novel={n} showTitle={false} />
            </div>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/40 to-black/85" />
            <span className="absolute right-4 top-4 z-10 rounded-full bg-black/50 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-sm">
              {i + 1} / {items.length}
            </span>
            <div className="relative z-10 flex flex-1 items-center justify-center pt-1 pb-3">
              <div className="relative aspect-[2/3] h-full max-h-[268px] overflow-hidden rounded-xl bg-muted shadow-[0_20px_44px_rgba(0,0,0,0.72)] ring-1 ring-white/20 transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-[1.03]">
                <Cover novel={n} showTitle={false} />
              </div>
            </div>
            <div className="relative z-10">
              {(() => {
                const kindLabel = n.kind === "웹툰" ? "웹툰" : "웹소설";
                const leadGenre = n.genres.find((g) => g && g !== kindLabel);
                const label = leadGenre ? `${kindLabel} · ${leadGenre}` : n.completed ? `${kindLabel} · 완결` : kindLabel;
                return <p className="mb-1 text-xs font-bold text-[#ffd200]">{label}</p>;
              })()}
              <p className="text-xl font-black leading-tight break-keep md:text-2xl">{n.title}</p>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/80 md:text-sm">{n.synopsis.replace(/\n/g, " ")}</p>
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
  const [myViews] = useViews();
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("tab") || "home";
  const tab = { hot: "home", rank: "most-read" }[requested] || requested; // 예전 주소도 열리게
  const setTab = (id) => router.replace(id === "home" ? "/" : `/?tab=${encodeURIComponent(id)}`, { scroll: false });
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

  // 편집자가 정한 순서(FEATURED_IDS)대로 놓고, 목록에 없는 작품은 그 뒤에 붙인다. 순위가 아니다.
  const ordered = useMemo(() => {
    const order = (n) => (FEATURED_ORDER.has(n.id) ? FEATURED_ORDER.get(n.id) : Number.MAX_SAFE_INTEGER);
    return [...visibleAll].sort((a, b) => order(a) - order(b));
  }, [visibleAll]);

  // 이 브라우저에서 실제로 읽은 횟수로만 정렬한다 (작품에 저장된 조회수는 섞지 않는다)
  const mostRead = useMemo(
    () => ordered.filter((n) => myViews[n.id] > 0).sort((a, b) => myViews[b.id] - myViews[a.id]),
    [ordered, myViews],
  );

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
  const recommended = ordered.slice(0, 48);
  // 분류별 줄은 추천 작품 줄에 없는 작품이 하나라도 있을 때만 싣는다 (같은 작품이 줄마다 반복되지 않게)
  const inRecommended = new Set(recommended.map((n) => n.id));
  const pick = (f) => {
    const items = ordered.filter(f).slice(0, 6);
    return items.some((n) => !inRecommended.has(n.id)) ? items : [];
  };
  const hasToons = ordered.some((n) => n.kind === "웹툰");
  const rows = {
    fantasy: pick((n) => matches(n, "판타지")),
    romance: pick((n) => n.genres.includes("로맨스판타지") || n.genres.includes("로맨스")),
    modern: pick((n) => n.genres.includes("현대판타지")),
    extra: pick((n) => n.kind === "웹툰" || matches(n, "단편")),
  };
  const filtered = tab === "most-read" ? mostRead : ordered.filter((n) => matches(n, tab));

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

        {tab === "home" ? (
          <>
            <Link href="/studio/" className="mt-8 mb-3 flex h-11 items-center justify-between rounded-lg bg-muted px-3 text-[13px] font-bold">
              <span>✍️ 집필실에서 쓴 이야기를 바로 연재해 보세요</span>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-foreground text-background">
                <ArrowRightIcon size={14} />
              </span>
            </Link>
            <Hero items={ordered.slice(0, 4)} />

            <SectionHead title="추천 작품" onMore={() => setTab("웹소설")} />
            <ul className="-mx-4 flex snap-x scroll-px-4 gap-1 overflow-x-auto no-scrollbar px-4 md:mx-0 md:grid md:grid-cols-6 md:gap-x-3 md:gap-y-5 md:overflow-visible md:px-0 lg:grid-cols-8 lg:gap-x-2.5 lg:gap-y-5" data-testid="home-recommended">
              {recommended.map((n) => (
                <li key={n.id} className="shrink-0 snap-start md:shrink">
                  <SmallCard novel={n} />
                </li>
              ))}
            </ul>
            <Banner href="/studio/" title="작가 스튜디오" sub="집필실 원고를 불러와 한 번에 연재해요" tone="bg-[#131313]" icon="🖋️" />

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
            <SectionHead title={tab === "most-read" ? "내가 많이 읽은 작품" : `${TABS.find((t) => t.id === tab)?.label || tab} 작품`} />
            {tab === "most-read" && (
              <p className="-mt-2 mb-3 px-1 text-xs text-muted-foreground break-keep">
                이 브라우저에서 읽은 횟수가 많은 순서예요. 다른 독자의 기록은 들어 있지 않아요.
              </p>
            )}
            {filtered.length === 0 ? (
              <EmptyTab tab={tab} onBrowse={() => setTab("웹소설")} />
            ) : (
              <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-6" data-testid="home-filtered-grid">
                {filtered.map((n) => (
                  <li key={n.id}>
                    <TallCard
                      novel={n}
                      sub={
                        tab === "most-read"
                          ? `이 브라우저에서 ${shortViews(myViews[n.id])}회`
                          : tab === "웹툰"
                            ? `${n.author} · 총 ${n.episodes?.length || 0}화`
                            : undefined
                      }
                    />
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
