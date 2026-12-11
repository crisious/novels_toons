"use client";
import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "./Icons";

export const THEME_KEY = "mn_theme";

export default function ThemeToggle({ className = "" }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    const sync = () => setDark(document.documentElement.classList.contains("dark"));
    window.addEventListener("mn-theme", sync);
    return () => window.removeEventListener("mn-theme", sync);
  }, []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
    window.dispatchEvent(new Event("mn-theme"));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`p-2 rounded-full hover:bg-muted transition-colors text-foreground focus:outline-none focus:ring-2 focus:ring-primary ${className}`}
      aria-label="어두운 화면 켜고 끄기"
      title={dark ? "밝은 화면으로" : "어두운 화면으로"}
    >
      {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
    </button>
  );
}
