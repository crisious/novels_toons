"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SearchIcon, XIcon } from "./Icons";
import Cover, { TypeBadges } from "./Cover";
import { useAllNovels, usePrefs, novelHref } from "@/lib/store";
import { visibleEpisodes } from "@/lib/schedule.mjs";

function extractSnippet(text, query, radius = 32) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (!flat || !query) return null;
  const idx = flat.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return null;
  const start = Math.max(0, idx - radius);
  const end = Math.min(flat.length, idx + query.length + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < flat.length ? "…" : "";
  return {
    before: prefix + flat.slice(start, idx),
    match: flat.slice(idx, idx + query.length),
    after: flat.slice(idx + query.length, end) + suffix,
  };
}

// 제목·작가·장르·줄거리로 작품 찾기
export default function SearchModal({ onClose }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const input = useRef(null);
  const itemRefs = useRef([]);
  const { all } = useAllNovels();
  const [prefs, setPrefs] = usePrefs();
  const hideAdult = !!prefs.hideAdult;

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const out = [];
    for (const n of all) {
      if (hideAdult && n.adult) continue;
      const titleHit = (n.title || "").toLowerCase().includes(t);
      const authorHit = (n.author || "").toLowerCase().includes(t);
      const genreHit = (n.genres || []).some((g) => g.toLowerCase().includes(t));
      const synopsisSnippet = extractSnippet(n.synopsis, t);
      if (titleHit || authorHit || genreHit || synopsisSnippet) {
        out.push({ novel: n, synopsisSnippet });
      }
    }
    return out;
  }, [q, all, hideAdult]);

  useEffect(() => {
    setActiveIndex(0);
  }, [q, hideAdult]);

  useEffect(() => {
    if (results.length > 0 && activeIndex >= results.length) {
      setActiveIndex(results.length - 1);
    }
  }, [results.length, activeIndex]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  useEffect(() => {
    input.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (results.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (e.key === "Enter") {
        const picked = results[activeIndex];
        if (!picked) return;
        e.preventDefault();
        onClose();
        router.push(novelHref(picked.novel));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, results, activeIndex, router]);

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-start justify-center p-4 pt-[10vh]" onClick={onClose}>
      <div
        className="w-full max-w-xl rounded-2xl bg-card border border-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="작품 검색"
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
          <SearchIcon size={18} className="text-muted-foreground shrink-0" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="작품 제목, 작가, 장르, 줄거리로 찾기"
            aria-label="작품 검색어"
            className="flex-1 bg-transparent outline-none text-base placeholder:text-muted-foreground"
          />
          <kbd className="hidden sm:inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
            ESC
          </kbd>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="닫기">
            <XIcon size={18} />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-2 text-xs">
          <span className="text-muted-foreground truncate">제목·작가·장르·줄거리 검색 · ↑↓ 이동 · Enter 열기</span>
          <label className="inline-flex shrink-0 items-center gap-1.5 font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideAdult}
              onChange={(e) => setPrefs({ ...prefs, hideAdult: e.target.checked })}
              data-testid="search-hide-adult"
              className="accent-[var(--primary)]"
            />
            19금 숨기기
          </label>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {q.trim() === "" ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              찾고 싶은 작품 제목, 작가, 장르 또는 줄거리 키워드를 입력해 주세요. (단축키 <kbd className="rounded bg-muted px-1 py-0.5 text-xs">⌘K</kbd> / <kbd className="rounded bg-muted px-1 py-0.5 text-xs">/</kbd>)
            </p>
          ) : results.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">‘{q}’에 맞는 작품이 없어요.</p>
          ) : (
            <ul className="divide-y divide-border" role="listbox" aria-label="검색 결과" data-testid="search-results">
              {results.map(({ novel: n, synopsisSnippet }, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={n.id}
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive ? "true" : "false"}
                    data-testid="search-result-item"
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <Link
                      href={novelHref(n)}
                      onClick={onClose}
                      className={`flex items-center gap-4 px-5 py-3 transition-colors ${
                        isActive ? "bg-muted" : "hover:bg-muted/70"
                      }`}
                    >
                      <div className="relative w-10 h-[60px] rounded overflow-hidden shrink-0">
                        <Cover novel={n} showTitle={false} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <TypeBadges novel={n} />
                        <p className="mt-1 font-bold text-sm truncate">{n.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {n.author} · {visibleEpisodes(n, Date.now()).length}화
                        </p>
                        {synopsisSnippet && (
                          <p
                            className="mt-1 text-xs text-muted-foreground line-clamp-2"
                            data-testid="search-synopsis-snippet"
                          >
                            {synopsisSnippet.before}
                            <mark className="rounded bg-primary/15 px-0.5 text-foreground font-semibold">
                              {synopsisSnippet.match}
                            </mark>
                            {synopsisSnippet.after}
                          </p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
