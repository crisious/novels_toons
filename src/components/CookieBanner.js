"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { CookieIcon, XIcon } from "./Icons";
import { useStorageConsent } from "@/lib/store";

// 첫 방문 안내. 고르면(또는 닫으면) 이 브라우저에서는 다시 뜨지 않는다.
export default function CookieBanner() {
  const [consent, updateConsent, ready] = useStorageConsent();
  const bannerRef = useRef(null);
  const visible = Boolean(ready && !consent);

  useEffect(() => {
    const root = document.documentElement;
    if (!visible) {
      root.style.removeProperty("--cookie-banner-space");
      return;
    }
    const syncSpace = () => {
      const h = bannerRef.current?.getBoundingClientRect().height || 0;
      if (h > 0) root.style.setProperty("--cookie-banner-space", `${Math.ceil(h + 24)}px`);
    };
    syncSpace();
    let ro = null;
    if (typeof ResizeObserver !== "undefined" && bannerRef.current) {
      ro = new ResizeObserver(syncSpace);
      ro.observe(bannerRef.current);
    }
    window.addEventListener("resize", syncSpace, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", syncSpace);
      root.style.removeProperty("--cookie-banner-space");
    };
  }, [visible]);

  const decide = (v) => {
    try {
      updateConsent(v);
    } catch {}
  };

  if (!visible) return null;
  return (
    <div
      ref={bannerRef}
      data-testid="cookie-banner"
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-[400px] z-50 p-4 sm:p-6 bg-card border border-border rounded-xl shadow-2xl flex flex-col gap-3 sm:gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="p-1.5 sm:p-2 bg-primary/10 rounded-full text-primary shrink-0">
          <CookieIcon size={22} />
        </div>
        <div className="space-y-1 pr-7">
          <h3 className="font-bold text-base sm:text-lg">브라우저 저장 안내 🍪</h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            이어 읽기와 조회수를 기억해 두려고 이 브라우저에만 열람 기록을 저장해요. ‘괜찮아요’를 누르면 열람 기록과 조회수를 저장하지 않으며, 언제든{" "}
            <Link href="/policy/" className="underline underline-offset-2 hover:text-foreground">
              운영 정책
            </Link>
            에서 바꿀 수 있어요.
          </p>
        </div>
        <button
          type="button"
          onClick={() => decide("dismissed")}
          className="text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-full p-1.5 transition absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5"
          aria-label="닫기"
        >
          <XIcon size={18} />
        </button>
      </div>
      <div className="flex gap-2 w-full">
        <button
          type="button"
          onClick={() => decide("declined")}
          className="flex-1 py-2 px-3 sm:px-4 rounded-lg bg-muted text-muted-foreground font-medium hover:bg-muted/80 transition text-sm"
        >
          괜찮아요
        </button>
        <button
          type="button"
          onClick={() => decide("accepted")}
          className="flex-1 py-2 px-3 sm:px-4 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 transition text-sm shadow-md"
        >
          좋아요! 냠냠
        </button>
      </div>
    </div>
  );
}
