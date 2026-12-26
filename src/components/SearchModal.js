"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SearchIcon, XIcon } from "./Icons";
import Cover, { TypeBadges } from "./Cover";
import { useAllNovels, usePrefs, novelHref } from "@/lib/store";
import { visibleEpisodes } from "@/lib/schedule.mjs";

// 제목·작가·장르로 작품 찾기 (원본의 검색 화면은 기록하지 못해 직접 설계함)
export default function SearchModal({ onClose }) {
  const [q, setQ] = useState("");
  const input = useRef(null);
  const { all } = useAllNovels();
  const [prefs, setPrefs] = usePrefs();
  const hideAdult = !!prefs.hideAdult;
  useEffect(() => {
    input.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return all.filter(
      (n) =>
        (!hideAdult || !n.adult) &&
        (n.title.toLowerCase().includes(t) ||
          n.author.toLowerCase().includes(t) ||
          n.genres.some((g) => g.toLowerCase().includes(t))),
    );
  }, [q, all, hideAdult]);
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-start justify-center p-4 pt-[10vh]" onClick={onClose}>
      <div
        className="w-full max-w-xl rounded-2xl bg-card border border-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="작품 검색"
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
          <SearchIcon size={18} className="text-muted-foreground shrink-0" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="작품 제목, 작가, 장르로 찾기"
            className="flex-1 bg-transparent outline-none text-base placeholder:text-muted-foreground"
          />
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="닫기">
            <XIcon size={18} />
          </button>
        </div>
        <div className="flex items-center justify-between border-b border-border bg-muted/30 px-5 py-2 text-xs">
          <span className="text-muted-foreground">제목·작가·장르 검색</span>
          <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer select-none">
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
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">찾고 싶은 작품 이름을 입력해 주세요.</p>
          ) : results.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">‘{q}’에 맞는 작품이 없어요.</p>
          ) : (
            <ul className="divide-y divide-border">
              {results.map((n) => (
                <li key={n.id}>
                  <Link href={novelHref(n)} onClick={onClose} className="flex items-center gap-4 px-5 py-3 hover:bg-muted transition-colors">
                    <div className="relative w-10 h-[60px] rounded overflow-hidden shrink-0">
                      <Cover novel={n} showTitle={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <TypeBadges novel={n} />
                      <p className="mt-1 font-bold text-sm truncate">{n.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {n.author} · {visibleEpisodes(n, Date.now()).length}화
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
