"use client";
import Link from "next/link";
import { useState } from "react";
import { SearchIcon } from "./Icons";
import ThemeToggle from "./ThemeToggle";
import SearchModal from "./SearchModal";
import { useUser } from "@/lib/store";

export const SITE_NAME = "Novels&Toons";
export const SITE_TAGLINE = "나만의AI소설";

export default function Header() {
  const [open, setOpen] = useState(false);
  const [user] = useUser();
  return (
    <>
      <header className="px-4 md:px-8 py-6 flex flex-col md:flex-row justify-between items-center sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b-[0.5px] border-black/5 dark:border-white/10 gap-4 md:gap-0">
        <h1 className="text-2xl font-bold font-serif tracking-tighter">
          <Link className="flex items-baseline gap-2" href="/">
            {SITE_NAME}
            <span className="text-sm font-normal text-muted-foreground">{SITE_TAGLINE}</span>
          </Link>
        </h1>
        <div className="flex gap-4 text-sm font-medium opacity-70 items-center flex-wrap justify-center">
          <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 hover:opacity-100 transition">
            <SearchIcon size={16} />
            검색
          </button>
          {user ? (
            <Link className="hover:opacity-100 transition bg-foreground text-background px-3 py-1 rounded-full" href="/studio/">
              스튜디오
            </Link>
          ) : (
            <Link className="hover:opacity-100 transition bg-foreground text-background px-3 py-1 rounded-full" href="/login/">
              로그인
            </Link>
          )}
          <Link className="hover:opacity-100 transition text-xs opacity-60" href="/spell/">
            맞춤법
          </Link>
          <Link className="hover:opacity-100 transition text-xs opacity-60" href="/policy/">
            이용약관
          </Link>
          <ThemeToggle />
        </div>
      </header>
      {open && <SearchModal onClose={() => setOpen(false)} />}
    </>
  );
}
