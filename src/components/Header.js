"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SearchIcon, PenIcon, LockIcon } from "./Icons";
import ThemeToggle from "./ThemeToggle";
import SearchModal from "./SearchModal";
import { useUser } from "@/lib/store";

export const SITE_NAME = "Novels&Toons";

const NAV = [
  { href: "/", label: "추천" },
  { href: "/?tab=웹소설", label: "웹소설", tab: "웹소설" },
  { href: "/?tab=웹툰", label: "웹툰", tab: "웹툰" },
  { href: "/library/", label: "내 서재" },
  { href: "/spell/", label: "맞춤법" },
  { href: "/studio/", label: "작가 스튜디오" },
];

// 큰 플랫폼식 머리말: 왼쪽 로고와 굵은 메뉴, 오른쪽 둥근 검색창과 아이콘
export default function Header() {
  const [open, setOpen] = useState(false);
  const [user] = useUser();
  const path = usePathname() || "/";
  const tab = useSearchParams()?.get("tab") || null;
  const isActive = (item) => {
    if (item.tab) return path === "/" && tab === item.tab;
    if (item.href === "/") return path === "/" && !["웹소설", "웹툰"].includes(tab);
    return path.startsWith(item.href);
  };
  return (
    <>
      <header className="sticky top-0 z-40 bg-background px-4 py-6 md:px-8">
        <div className="mx-auto flex max-w-[1154px] flex-wrap items-center gap-x-10 gap-y-3 md:h-12 md:flex-nowrap">
          <h1 className="shrink-0 text-[22px] font-black tracking-[-0.04em]">
            <Link href="/" className="flex items-center gap-1.5">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-foreground text-[13px] font-black text-background">N</span>
              {SITE_NAME}
            </Link>
          </h1>
          <nav className="order-3 -mx-4 w-[calc(100%+2rem)] overflow-x-auto no-scrollbar px-4 md:order-none md:mx-0 md:w-auto md:px-0">
            <ul className="flex items-center gap-7 whitespace-nowrap md:gap-8">
              {NAV.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className={`relative block py-1 text-base font-bold transition-colors ${
                      isActive(item) ? "text-foreground after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded after:bg-foreground" : "text-foreground/80 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="hidden h-[34px] w-[200px] items-center justify-between rounded-full border border-border px-3 text-[13px] text-muted-foreground transition hover:border-foreground/40 md:flex"
            >
              제목, 작가를 입력하세요.
              <SearchIcon size={16} className="text-foreground" />
            </button>
            <button type="button" onClick={() => setOpen(true)} className="md:hidden" aria-label="검색">
              <SearchIcon size={22} />
            </button>
            <Link href="/spell/" aria-label="맞춤법 검사기" title="맞춤법 검사기" className="hidden sm:block">
              <PenIcon size={22} />
            </Link>
            <Link href={user ? "/studio/" : "/login/"} aria-label={user ? "작가 스튜디오" : "로그인"} title={user ? "작가 스튜디오" : "로그인"}>
              {user ? (
                <span className="grid h-7 w-7 place-items-center rounded-full bg-foreground text-xs font-bold text-background">
                  {(user.name || "?").slice(0, 1)}
                </span>
              ) : (
                <LockIcon size={22} />
              )}
            </Link>
            <ThemeToggle className="!p-1" />
          </div>
        </div>
      </header>
      {open && <SearchModal onClose={() => setOpen(false)} />}
    </>
  );
}
