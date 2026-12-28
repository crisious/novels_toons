"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, ListIcon, XIcon } from "@/components/Icons";
import {
  countViewOnce,
  findNovel,
  getReadScroll,
  isTrackingAllowed,
  novelHref,
  readHref,
  setLastRead,
  setReadScroll,
  usePrefs,
} from "@/lib/store";
import { formatPublishAt, isEpisodeVisible, visibleEpisodes } from "@/lib/schedule.mjs";
import { isSceneBreak } from "@/lib/scene.mjs";
import { BASE_PATH } from "@/lib/base";
import ToonImage from "@/components/ToonImage";
import AdultGate, { useAdultAccess } from "@/components/AdultGate";

// 정적 회차 JSON 캐시 (다음 화 미리 불러오기 포함)
const EP_CACHE = new Map();

const LINE_HEIGHT_OPTIONS = [
  { id: "compact", label: "좁게", value: 1.6 },
  { id: "normal", label: "보통", value: 1.9 },
  { id: "relaxed", label: "넓게", value: 2.25 },
];

const WIDTH_OPTIONS = [
  { id: "narrow", label: "좁게", cls: "max-w-xl" },
  { id: "normal", label: "보통", cls: "max-w-3xl" },
  { id: "wide", label: "넓게", cls: "max-w-4xl" },
];

const THEME_OPTIONS = [
  { id: "default", label: "기본" },
  { id: "sepia", label: "세피아" },
  { id: "night", label: "차분한 야간" },
];

const READER_THEME_VARS = {
  default: null,
  sepia: {
    "--background": "#f5efe2",
    "--foreground": "#3b2f21",
    "--card": "#efe6d4",
    "--card-foreground": "#3b2f21",
    "--muted": "#e8ddc6",
    "--muted-foreground": "#6f5d47",
    "--border": "#dfd2b7",
    "--primary": "#5a4128",
    "--primary-foreground": "#fdfaf3",
  },
  night: {
    "--background": "#15181e",
    "--foreground": "#d8dce6",
    "--card": "#1d212a",
    "--card-foreground": "#d8dce6",
    "--muted": "#242936",
    "--muted-foreground": "#98a2b3",
    "--border": "#2d3342",
    "--primary": "#e2e8f0",
    "--primary-foreground": "#15181e",
  },
};

function isEditableElement(target) {
  if (!target || typeof target !== "object") return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return false;
}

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
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progress, setProgress] = useState(0);

  const navigatedInReaderRef = useRef(false);
  const restoredKeyRef = useRef(null);
  const activeTocItemRef = useRef(null);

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
    return { novel, ep, idx, episodes: visEps, isToon, prev: visEps[idx - 1], next: visEps[idx + 1] };
  }, [q]);

  const isAdult = Boolean(data && !data.missing && data.novel.adult);
  const { verified: adultVerified, checked: adultChecked, confirm: confirmAdult } = useAdultAccess(isAdult);
  const adultBlocked = isAdult && (!adultChecked || !adultVerified);

  const activeNovelId = data && !data.missing ? data.novel.id : null;
  const activeEpId = data && !data.missing ? data.ep.id : null;
  const activeEpNo = data && !data.missing ? data.ep.no : null;
  const currentBodyKey = activeNovelId && activeEpNo != null ? `${activeNovelId}/${activeEpNo}` : null;
  const currentEpKey = activeNovelId && activeEpId ? `${activeNovelId}:${activeEpId}` : null;

  const external = currentBodyKey && loaded?.key === currentBodyKey ? loaded : null;
  const isLoading = Boolean(
    data && !data.missing && data.ep.hasBody && !data.ep.paragraphs && (!external || external.loading),
  );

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

  // 세션 중복 방지 조회수 & 이어 읽기 기록
  useEffect(() => {
    if (!data || data.missing || adultBlocked) return;
    countViewOnce(data.novel.id);
    countViewOnce(data.ep.id);
    setLastRead(data.novel.id, data.ep.id);
  }, [data, adultBlocked]);

  const go = useCallback(
    (target) => {
      if (!data || data.missing || !target) return;
      navigatedInReaderRef.current = true;
      setTocOpen(false);
      const url = readHref(data.novel, target);
      window.history.pushState(null, "", BASE_PATH + url);
      setQ({ n: data.novel.id, e: target.id });
    },
    [data],
  );

  // 본문 로드 완료 후 스크롤 위치 복원 (다른 회차로 이동 시 최상단 시작)
  useEffect(() => {
    if (!currentEpKey || !data || data.missing || adultBlocked || isLoading) return;
    if (restoredKeyRef.current === currentEpKey) return;

    const shouldStartTop = navigatedInReaderRef.current;
    navigatedInReaderRef.current = false;

    const savedY = !shouldStartTop && isTrackingAllowed() ? getReadScroll(data.novel.id, data.ep.id) : 0;
    const targetY = shouldStartTop ? 0 : savedY;

    let cancelled = false;
    const applyScroll = () => {
      if (cancelled) return;
      window.scrollTo(0, targetY);
      restoredKeyRef.current = currentEpKey;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const pct = maxScroll <= 0 ? (targetY > 0 ? 100 : 0) : Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      setProgress(pct);
    };

    const rafId = window.requestAnimationFrame(applyScroll);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [currentEpKey, data, adultBlocked, isLoading]);

  // 실시간 독서 진행률 계산 및 스크롤 위치 저장
  useEffect(() => {
    if (!currentEpKey || !data || data.missing || adultBlocked || isLoading) return;

    let saveTimer = null;
    const calcProgress = () => {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = window.scrollY || 0;
      const pct = maxScroll <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((y / maxScroll) * 100)));
      setProgress(pct);
    };

    const persistScroll = () => {
      if (restoredKeyRef.current !== currentEpKey) return;
      if (!isTrackingAllowed()) return;
      setReadScroll(data.novel.id, data.ep.id, window.scrollY || 0);
    };

    const onScroll = () => {
      calcProgress();
      if (restoredKeyRef.current !== currentEpKey) return;
      if (saveTimer) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(persistScroll, 180);
    };

    calcProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", calcProgress, { passive: true });
    window.addEventListener("pagehide", persistScroll);
    window.addEventListener("beforeunload", persistScroll);

    return () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", calcProgress);
      window.removeEventListener("pagehide", persistScroll);
      window.removeEventListener("beforeunload", persistScroll);
    };
  }, [currentEpKey, data, adultBlocked, isLoading]);

  // 목차 드로어가 열릴 때 배경 스크롤 잠금 + 현재 회차로 스크롤
  useEffect(() => {
    if (!tocOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const rafId = window.requestAnimationFrame(() => {
      activeTocItemRef.current?.scrollIntoView({ block: "center" });
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
    };
  }, [tocOpen]);

  // 키보드 단축키: Escape로 목차 닫기, 입력 포커스/모달이 아닐 때 ArrowLeft/ArrowRight로 회차 이동
  useEffect(() => {
    if (!data || data.missing || adultBlocked) return;
    const onKeyDown = (e) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (tocOpen) {
          e.preventDefault();
          setTocOpen(false);
        } else if (settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (tocOpen || document.querySelector('[role="dialog"]')) return;

      if (e.key === "ArrowLeft" && data.prev) {
        e.preventDefault();
        go(data.prev);
      } else if (e.key === "ArrowRight" && data.next) {
        e.preventDefault();
        go(data.next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, adultBlocked, tocOpen, settingsOpen, go]);

  if (!q) return <main className="min-h-screen" />;
  if (!data || data.missing) {
    return (
      <main
        className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-8 text-center"
        data-testid={data?.scheduled ? "scheduled-blocked" : "episode-missing"}
      >
        <h1 className="text-xl font-bold">
          {data?.scheduled ? "아직 공개되지 않은 예약 회차예요" : "회차를 찾을 수 없어요"}
        </h1>
        {!data?.scheduled && (
          <p className="text-sm text-muted-foreground break-keep">주소가 바뀌었거나 연재가 끝나 내려간 작품일 수 있어요.</p>
        )}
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

  const { novel, ep, idx, episodes, isToon, prev, next } = data;
  const paragraphs = isToon
    ? []
    : ep.paragraphs
      ? ep.paragraphs
      : external?.paragraphs || [];
  const authorComment = ep.authorComment || external?.authorComment || "";
  const charCount =
    external?.charCount ||
    ep.charCount ||
    paragraphs.reduce((acc, p) => acc + (typeof p === "string" ? p.length : 0), 0);
  const isFinal = Boolean(novel.completed && !next);
  const size = prefs.fontSize || 18;
  const serif = prefs.serif ?? true;
  const lineHeightId = LINE_HEIGHT_OPTIONS.some((o) => o.id === prefs.lineHeight) ? prefs.lineHeight : "normal";
  const lineHeightValue = LINE_HEIGHT_OPTIONS.find((o) => o.id === lineHeightId)?.value || 1.9;
  const readerWidthId = WIDTH_OPTIONS.some((o) => o.id === prefs.readerWidth) ? prefs.readerWidth : "normal";
  const readerWidthClass = WIDTH_OPTIONS.find((o) => o.id === readerWidthId)?.cls || "max-w-3xl";
  const readerThemeId = THEME_OPTIONS.some((o) => o.id === prefs.readerTheme) ? prefs.readerTheme : "default";
  const themeVars = READER_THEME_VARS[readerThemeId] || undefined;

  return (
    <main
      className="min-h-screen bg-background text-foreground pb-24 transition-colors"
      style={themeVars}
      data-reader-theme={readerThemeId}
      data-reader-width={readerWidthId}
      data-reader-line-height={lineHeightId}
    >
      {/* 상단 고정 독서 진행률 바 */}
      <div
        role="progressbar"
        aria-label="독서 진행률"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        data-testid="reader-progress"
        className="fixed inset-x-0 top-0 z-50 h-[3px] bg-border/60 pointer-events-none"
      >
        <div
          className="h-full bg-primary transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* 뷰어 상단 컨트롤 바 */}
      <div className="border-b border-border bg-background/95 backdrop-blur-sm">
        <div className={`${readerWidthClass} mx-auto px-4 md:px-8 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-2 sm:gap-3`}>
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            data-testid="reader-toc-btn"
            className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 sm:-ml-1 rounded-full bg-muted text-foreground hover:opacity-85 transition text-xs font-bold whitespace-nowrap"
            aria-label="회차 목차 열기"
            aria-expanded={tocOpen}
          >
            <ListIcon size={16} />
            <span>목차</span>
            <span className="text-[11px] font-medium text-muted-foreground">
              {idx + 1}/{episodes.length}
            </span>
          </button>

          <div className="min-w-0 flex-1" data-testid="reader-toolbar-title">
            <Link href={novelHref(novel)} className="block text-xs text-muted-foreground hover:text-foreground truncate">
              {novel.title}
            </Link>
            <p className="text-sm font-bold truncate">
              {ep.no}화 {ep.title}
            </p>
          </div>

          <div
            data-testid="reader-toolbar-controls"
            className="flex w-full items-center justify-between gap-1.5 border-t border-border/60 pt-2 text-sm sm:w-auto sm:shrink-0 sm:justify-end sm:gap-1 sm:border-t-0 sm:pt-0"
          >
            {!isToon && (
              <div className="flex items-center gap-1.5 sm:gap-1">
                <button
                  type="button"
                  onClick={() => setPrefs({ ...prefs, serif: !serif })}
                  className="h-8 px-3 sm:h-auto sm:px-2.5 sm:py-1 rounded-full bg-muted text-muted-foreground hover:text-foreground transition text-xs font-medium whitespace-nowrap"
                  title="글꼴 바꾸기"
                >
                  {serif ? "명조" : "고딕"}
                </button>
                <button
                  type="button"
                  onClick={() => setPrefs({ ...prefs, fontSize: Math.max(14, size - 1) })}
                  className="w-8 h-8 rounded-full bg-muted text-muted-foreground hover:text-foreground transition text-xs font-bold shrink-0"
                  aria-label="글자 작게"
                >
                  가-
                </button>
                <button
                  type="button"
                  onClick={() => setPrefs({ ...prefs, fontSize: Math.min(26, size + 1) })}
                  className="w-8 h-8 rounded-full bg-muted text-muted-foreground hover:text-foreground transition text-xs font-bold shrink-0"
                  aria-label="글자 크게"
                >
                  가+
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              data-testid="reader-settings-btn"
              aria-expanded={settingsOpen}
              className={`ml-auto sm:ml-0 h-8 px-3 sm:h-auto sm:py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition ${
                settingsOpen
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              보기 설정
            </button>
          </div>
        </div>

        {settingsOpen && (
          <div className="border-t border-border bg-card/80" data-testid="reader-settings-panel">
            <div className={`${readerWidthClass} mx-auto px-4 md:px-8 py-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs`}>
              {!isToon && (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-muted-foreground">줄간격</span>
                    <div className="flex gap-1">
                      {LINE_HEIGHT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`reader-lh-${opt.id}`}
                          onClick={() => setPrefs({ ...prefs, lineHeight: opt.id })}
                          aria-pressed={lineHeightId === opt.id}
                          className={`px-2.5 py-1 rounded-full font-medium transition ${
                            lineHeightId === opt.id
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-muted-foreground">본문 폭</span>
                    <div className="flex gap-1">
                      {WIDTH_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`reader-width-${opt.id}`}
                          onClick={() => setPrefs({ ...prefs, readerWidth: opt.id })}
                          aria-pressed={readerWidthId === opt.id}
                          className={`px-2.5 py-1 rounded-full font-medium transition ${
                            readerWidthId === opt.id
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <div className="flex items-center gap-2">
                <span className="font-bold text-muted-foreground">배경 테마</span>
                <div className="flex gap-1">
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`reader-theme-${opt.id}`}
                      onClick={() => setPrefs({ ...prefs, readerTheme: opt.id })}
                      aria-pressed={readerThemeId === opt.id}
                      className={`px-2.5 py-1 rounded-full font-medium transition ${
                        readerThemeId === opt.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <span className="ml-auto hidden sm:inline text-[11px] text-muted-foreground">
                키보드 ← / → 화 이동 · 진행률 {progress}%
              </span>
            </div>
          </div>
        )}
      </div>

      <article className={`${readerWidthClass} mx-auto px-6 md:px-8 pt-12 transition-[max-width] duration-200`}>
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
          {!isToon && !ep.hasBody && !ep.paragraphs && (
            <p className="mt-6 inline-block text-xs text-muted-foreground bg-muted rounded-full px-3 py-1">
              본문을 준비하고 있어요. 곧 공개할게요.
            </p>
          )}
        </header>

        {isToon && (
          <div className="-mx-6 md:mx-auto md:max-w-[720px]">
            {ep.images.map((src, i) => (
              <ToonImage key={src} src={src} alt={ep.alt?.[i] || `${ep.no}화 ${i + 1}번째 컷`} eager={i < 2} />
            ))}
            {novel.aiAssisted && (
              <p className="mt-4 text-center text-xs text-muted-foreground">
                이 회차의 그림은 AI의 도움을 받아 만들었어요.
              </p>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="py-20 text-center text-sm text-muted-foreground">원고를 불러오는 중이에요…</div>
        ) : external?.error ? (
          <div className="py-20 text-center text-sm text-muted-foreground">
            원고를 불러오지 못했어요. 새로고침해 주세요.
          </div>
        ) : (
          <div
            className={`reader-body ${serif ? "font-serif" : "font-sans"}`}
            style={{ fontSize: `${size}px`, lineHeight: lineHeightValue }}
          >
            {paragraphs.map((p, i) =>
              isSceneBreak(p) ? (
                <div key={i} role="separator" aria-label="장면 전환" className="my-10 text-center text-muted-foreground tracking-[0.5em]">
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

        <div className="mt-12 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            data-testid="reader-toc-bottom-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-border bg-card text-xs font-bold hover:border-primary transition"
          >
            <ListIcon size={14} /> 회차 목차 ({idx + 1}/{episodes.length})
          </button>
          <Link
            href={novelHref(novel)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-border bg-card text-xs font-bold text-muted-foreground hover:text-foreground hover:border-primary transition"
          >
            작품 정보
          </Link>
        </div>

        <nav className="mt-6 grid grid-cols-2 gap-4" aria-label="이전·다음 회차 이동">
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
              <span className="block text-xs mb-1">{novel.completed ? "완결 화예요" : "연재 중인 최신 화예요"}</span>
              <span className="block font-bold">회차 목록으로</span>
            </Link>
          )}
        </nav>
      </article>

      {/* 회차 목차 슬라이드 드로어 */}
      {tocOpen && (
        <div
          className="fixed inset-0 z-[70] flex bg-black/50 backdrop-blur-xs"
          onClick={() => setTocOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="회차 목차"
            data-testid="reader-toc-drawer"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-sm flex-col border-r border-border bg-card text-card-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">{novel.title}</p>
                <p className="text-sm font-bold">회차 목차 · 총 {episodes.length}화</p>
              </div>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                aria-label="목차 닫기"
                data-testid="reader-toc-close"
                className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition"
              >
                <XIcon size={18} />
              </button>
            </div>
            {episodes.length > 20 && (
              <div className="flex gap-1.5 overflow-x-auto border-b border-border px-4 py-2.5 no-scrollbar" data-testid="toc-range-jump">
                {Array.from({ length: Math.ceil(episodes.length / 10) }, (_, gi) => {
                  const startNo = gi * 10 + 1;
                  const endNo = Math.min(episodes.length, startNo + 9);
                  const activeGroup = ep.no >= startNo && ep.no <= endNo;
                  return (
                    <button
                      key={startNo}
                      type="button"
                      onClick={() => {
                        const target = document.querySelector(`[data-testid="toc-ep-${startNo}"]`);
                        target?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        activeGroup
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {startNo}~{endNo}
                    </button>
                  );
                })}
              </div>
            )}
            <ul className="flex-1 overflow-y-auto divide-y divide-border">
              {episodes.map((item) => {
                const isCurrent = item.id === ep.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      ref={isCurrent ? activeTocItemRef : undefined}
                      onClick={() => go(item)}
                      aria-current={isCurrent ? "page" : undefined}
                      data-testid={`toc-ep-${item.no}`}
                      className={`w-full px-5 py-3.5 text-left transition flex items-center justify-between gap-3 ${
                        isCurrent
                          ? "bg-primary/10 text-foreground font-bold"
                          : "hover:bg-muted/70 text-foreground/85"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground">
                          {item.no}화{item.label ? ` · ${item.label}` : ""}
                        </p>
                        <p className="text-sm truncate mt-0.5">{item.title}</p>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                          읽는 중
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-border px-5 py-3 flex items-center justify-between text-xs text-muted-foreground">
              <Link href={novelHref(novel)} onClick={() => setTocOpen(false)} className="font-bold text-foreground hover:underline">
                작품 상세 페이지로
              </Link>
              <span>ESC 닫기</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
