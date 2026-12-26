"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export const ADULT_VERIFIED_KEY = "mn_adult_verified";
const ADULT_EVT = "mn-adult-verified";

export function isAdultVerified() {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(ADULT_VERIFIED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markAdultVerified() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ADULT_VERIFIED_KEY, "1");
    window.dispatchEvent(new CustomEvent(ADULT_EVT));
  } catch {}
}

export function useAdultAccess(isAdult) {
  const [session, setSession] = useState({ checked: false, verified: false });

  useEffect(() => {
    const sync = () => setSession({ checked: true, verified: isAdultVerified() });
    sync();
    window.addEventListener(ADULT_EVT, sync);
    return () => window.removeEventListener(ADULT_EVT, sync);
  }, []);

  const confirm = () => {
    markAdultVerified();
    setSession({ checked: true, verified: true });
  };

  // 작품 정보가 늦게 와서 isAdult가 나중에 true가 되어도, 확인 전에는 한 순간도 열리지 않게 그때그때 계산한다
  return { verified: !isAdult || session.verified, checked: !isAdult || session.checked, confirm };
}

export default function AdultGate({ title, onConfirm }) {
  const router = useRouter();
  return (
    <main className="min-h-[75vh] flex items-center justify-center bg-background text-foreground p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="adult-gate-title"
        data-testid="adult-gate"
        className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-2xl space-y-5"
      >
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#ff3b30] text-xl font-black text-white shadow-md">
          19
        </div>
        <div className="space-y-2">
          <h1 id="adult-gate-title" className="text-xl font-bold">
            성인 콘텐츠 열람 확인
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground break-keep">
            {title ? `‘${title}’은(는) ` : "이 작품은 "}만 19세 이상만 열람할 수 있는 성인 콘텐츠입니다.
            현재 브라우저 세션에서 성인 여부를 확인한 뒤 본문과 회차 목록을 볼 수 있습니다.
          </p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => router.push("/")}
            data-testid="adult-gate-cancel"
            className="flex-1 rounded-lg border border-border bg-muted py-3 text-sm font-bold text-foreground transition hover:opacity-90"
          >
            돌아가기
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="adult-gate-confirm"
            className="flex-1 rounded-lg bg-[#ff3b30] py-3 text-sm font-bold text-white transition hover:opacity-90"
          >
            19세 이상 확인
          </button>
        </div>
      </div>
    </main>
  );
}
