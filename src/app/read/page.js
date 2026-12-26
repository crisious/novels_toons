"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, ListIcon } from "@/components/Icons";
import { countView, findNovel, novelHref, readHref, setLastRead, usePrefs } from "@/lib/store";
import { formatPublishAt, isEpisodeVisible, visibleEpisodes } from "@/lib/schedule.mjs";
import { sampleBody } from "@/lib/novels";
import { BASE_PATH } from "@/lib/base";
import ToonImage from "@/components/ToonImage";
import AdultGate, { useAdultAccess } from "@/components/AdultGate";

// 정적 회차 JSON 캐시 (다음 화 미리 불러오기 포함)
const EP_CACHE = new Map();

async function fetchEpisodeBody(novelId, epNo) {
  const key = `${novelId}/${epNo}`;
  if (EP_CACHE.has(key)) return EP_CACHE.get(key);
  const res = await fetch(`${BASE_PATH}/novels/${encodeURIComponent(novelId)}/${epNo}.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  EP_CACHE.set(key, data);
  return data;
}

// 회차 읽기 화면 (/read/?n=작품&e=회차)
export default function ReadPage() {
  const [q, setQ] = useState(null);
  const [prefs, setPrefs] = usePrefs();
  const [loaded, setLoaded] = useState(null); // { key, paragraphs, authorComment, charCount, error }

  useEffect(() => {
    const read = () => {
      const p = new URLSearchParams(window.location.search);
      setQ({ n: p.get("n"), e: p.get("e") });
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const data = useMemo(() => {
    if (!q) return null;
    const novel = findNovel(q.n);
    if (!novel) return { missing: true };
    const now = Date.now();
    const rawMatched = q.e ? novel.episodes.find((e) => e.id === q.e) : null;
    if (rawMatched && !isEpisodeVisible(rawMatched, now)) {
      return { missing: true, scheduled: true, novel, publishAt: rawMatched.publishAt };
    }
    const visEps = visibleEpisodes(novel, now);
    if (visEps.length === 0) return { missing: true, novel };
    const idx = Math.max(0, visEps.findIndex((e) => e.id === q.e));
    const ep = visEps[idx];
    if (!ep) return { missing: true };
    const isToon = !!ep.images?.length;
    return { novel, ep, idx, isToon, prev: visEps[idx - 1], next: visEps[idx + 1] };
  }, [q]);

  const isAdult = Boolean(data && !data.missing && data.novel.adult);
  const { verified: adultVerified, checked: adultChecked, confirm: confirmAdult } = useAdultAccess(isAdult);
  const adultBlocked = isAdult && (!adultChecked || !adultVerified);

  // 외부 정적 JSON 회차 본문 불러오기
  useEffect(() => {
    if (!data || data.missing || adultBlocked || data.isToon || data.ep.paragraphs || !data.ep.hasBody) {
      setLoaded(null);
      return;
    }
    const key = `${data.novel.id}/${data.ep.no}`;
    if (EP_CACHE.has(key)) {
      const cached = EP_CACHE.get(key);
      setLoaded({ key, ...cached });
      if (data.next?.hasBody) fetchEpisodeBody(data.novel.id, data.next.no).catch(() => {});
      return;
    }
    let alive = true;
    setLoaded({ key, loading: true });
    fetchEpisodeBody(data.novel.id, data.ep.no)
      .then((body) => {
        if (!alive) return;
        setLoaded({ key, ...body });
        if (data.next?.hasBody) fetchEpisodeBody(data.novel.id, data.next.no).catch(() => {});
      })
      .catch(() => {
        if (alive) setLoaded({ key, error: true });
      });
    return () => {
      alive = false;
    };
  }, [data, adultBlocked]);

  useEffect(() => {
    if (!data || data.missing || adultBlocked) return;
    countView(data.novel.id);
    countView(data.ep.id);
    setLastRead(data.novel.id, data.ep.id);
    window.scrollTo(0, 0);
  }, [data, adultBlocked]);

  if (!q) return <main className="min-h-screen" />;
  if (!data || data.missing) {
    return (
      <main className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-8 text-center" data-testid={data?.scheduled ? "scheduled-blocked" : "episode-missing"}>
        <p className="text-xl font-bold">
          {data?.scheduled ? "아직 공개되지 않은 예약 회차예요" : "회차를 찾을 수 없어요"}
        </p>
        {data?.scheduled && data?.publishAt && (
          <p className="text-sm text-muted-foreground">공개 예정 시각: {formatPublishAt(data.publishAt)}</p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {data?.novel && (
            <Link href={novelHref(data.novel)} className="px-5 py-2 rounded-full bg-muted text-foreground font-bold">
              작품 페이지로
            </Link>
          )}
          <Link href="/" className="px-6 py-2 rounded-full bg-primary text-primary-foreground font-bold">
            첫 화면으로
          </Link>
        </div>
      </main>
    );
  }
  if (isAdult && !adultChecked) return <main className="min-h-screen bg-background" />;
  if (isAdult && !adultVerified) return <AdultGate title={data.novel.title} onConfirm={confirmAdult} />;
  const { novel, ep, isToon, prev, next } = data;
  const currentKey = `${novel.id}/${ep.no}`;
  const external = loaded?.key === currentKey ? loaded : null;
  const isLoading = Boolean(ep.hasBody && !ep.paragraphs && (!external || external.loading));
  const paragraphs = isToon
    ? []
    : ep.paragraphs
      ? ep.paragraphs
      : ep.hasBody
        ? external?.paragraphs || []
        : sampleBody(novel.id, ep.no);
  const authorComment = ep.authorComment || external?.authorComment || "";
  const charCount =
    external?.charCount ||
    ep.charCount ||
    paragraphs.reduce((acc, p) => acc + (typeof p === "string" ? p.length : 0), 0);
  const isFinal = Boolean(novel.completed && !next);
  const size = prefs.fontSize || 18;
  const serif = prefs.serif ?? true;
  const go = (target) => {
    const url = readHref(novel, target);
    window.history.pushState(null, "", BASE_PATH + url);
    setQ({ n: novel.id, e: target.id });
  };

  return (
    <main className="min-h-screen bg-background text-foreground pb-24">
      <div className="border-b border-border bg-background">
        <div className="max-w-3xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
          <Link href={novelHref(novel)} className="p-2 -ml-2 rounded-full hover:bg-muted transition" aria-label="회차 목록">
            <ListIcon size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground truncate">{novel.title}</p>
            <p className="text-sm font-bold truncate">
              {ep.no}화 {ep.title}
            </p>
          </div>
          {!isToon && (
            <div className="flex items-center gap-1 text-sm">
              <button
                type="button"
                onClick={() => setPrefs({ ...prefs, serif: !serif })}
                className="px-2.5 py-1 rounded-full bg-muted text-muted-foreground hover:text-foreground transition"
                title="글꼴 바꾸기"
              >
                {serif ? "명조" : "고딕"}
              </button>
              <button
                type="button"
                onClick={() => setPrefs({ ...prefs, fontSize: Math.max(14, size - 1) })}
                className="w-8 h-8 rounded-full bg-muted text-muted-foreground hover:text-foreground transition"
                aria-label="글자 작게"
              >
                가-
              </button>
              <button
                type="button"
                onClick={() => setPrefs({ ...prefs, fontSize: Math.min(26, size + 1) })}
                className="w-8 h-8 rounded-full bg-muted text-muted-foreground hover:text-foreground transition"
                aria-label="글자 크게"
              >
                가+
              </button>
            </div>
          )}
        </div>
      </div>

      <article className="max-w-3xl mx-auto px-6 md:px-8 pt-12">
        <header className="mb-12 text-center">
          <p className="text-sm font-medium text-primary mb-2">
            {ep.no}화{ep.label ? ` · ${ep.label}` : ""}
            {isFinal ? " · 완결" : ""}
          </p>
          <h1 className="text-3xl md:text-4xl font-bold break-keep">{ep.title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {novel.author} · {ep.date}
            {!isToon && charCount > 0 ? ` · 약 ${charCount.toLocaleString("en-US")}자` : ""}
          </p>
          {novel.source === "seed" && !isToon && !ep.hasBody && !ep.paragraphs && (
            <p className="mt-6 inline-block text-xs text-muted-foreground bg-muted rounded-full px-3 py-1">
              예시 작품이에요. 본문은 화면 확인용 예문입니다.
            </p>
          )}
        </header>
        {isToon && (
          <div className="-mx-6 md:mx-auto md:max-w-[720px]">
            {ep.images.map((src, i) => (
              <ToonImage key={src} src={src} alt={ep.alt?.[i] || `${ep.no}화 ${i + 1}번째 컷`} eager={i < 2} />
            ))}
            {novel.aiAssisted && <p className="mt-4 text-center text-xs text-muted-foreground">이 회차의 그림은 AI의 도움을 받아 만들었어요.</p>}
          </div>
        )}
        {isLoading ? (
          <div className="py-20 text-center text-sm text-muted-foreground">원고를 불러오는 중이에요…</div>
        ) : external?.error ? (
          <div className="py-20 text-center text-sm text-muted-foreground">원고를 불러오지 못했어요. 새로고침해 주세요.</div>
        ) : (
          <div
            className={`reader-body leading-[1.9] ${serif ? "font-serif" : "font-sans"}`}
            style={{ fontSize: `${size}px` }}
          >
            {paragraphs.map((p, i) =>
              typeof p === "object" ? (
                <div key={i} className="my-10 text-center text-muted-foreground tracking-[0.5em]">
                  * * *
                </div>
              ) : (
                <p key={i}>{p}</p>
              ),
            )}
          </div>
        )}
        {isFinal && !isLoading && (
          <p className="mt-14 text-center text-sm font-bold tracking-[0.35em] text-muted-foreground">— 완 결 —</p>
        )}
        {authorComment && (
          <aside className="mt-12 p-6 rounded-xl bg-muted/60 border border-border">
            <p className="text-sm font-bold mb-2">작가의 말</p>
            <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">{authorComment}</p>
          </aside>
        )}
        <nav className="mt-16 grid grid-cols-2 gap-4">
          {prev ? (
            <button
              type="button"
              onClick={() => go(prev)}
              className="p-5 rounded-xl border border-border bg-card hover:border-primary transition text-left"
            >
              <span className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                <ArrowLeftIcon size={14} /> 이전 화
              </span>
              <span className="block font-bold truncate">{prev.title}</span>
            </button>
          ) : (
            <div />
          )}
          {next ? (
            <button
              type="button"
              onClick={() => go(next)}
              className="p-5 rounded-xl border border-border bg-card hover:border-primary transition text-right"
            >
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground mb-1">
                다음 화 <ArrowRightIcon size={14} />
              </span>
              <span className="block font-bold truncate">{next.title}</span>
            </button>
          ) : (
            <Link
              href={novelHref(novel)}
              className="p-5 rounded-xl border border-dashed border-border text-right text-muted-foreground hover:border-primary transition"
            >
              <span className="block text-xs mb-1">{novel.completed ? "완결 화예요" : "마지막 회차예요"}</span>
              <span className="block font-bold">회차 목록으로</span>
            </Link>
          )}
        </nav>
      </article>
    </main>
  );
}
