"use client";
import { useState } from "react";
import { KEYS, clearReadingHistory, useStorageConsent, useStored, useViews } from "@/lib/store";

const EMPTY_OBJ = {};

export default function ConsentControls() {
  const [consent, updateConsent, ready] = useStorageConsent();
  const [views] = useViews();
  const [lastRead] = useStored(KEYS.lastRead, EMPTY_OBJ);
  const [notice, setNotice] = useState("");

  const viewCount = Object.keys(views || {}).length;
  const lastReadCount = Object.keys(lastRead || {}).length;

  const statusText = !ready
    ? "불러오는 중…"
    : consent === "accepted"
      ? "허용됨 (읽던 회차·조회수 기록)"
      : consent === "declined"
        ? "거부됨 (읽던 회차·조회수 기록 안 함)"
        : "미선택 (기본 허용 — 거부로 바꾸면 기록을 중단하고 기존 열람 기록을 지웁니다)";

  const choose = (next) => {
    updateConsent(next);
    setNotice(
      next === "declined"
        ? "열람 기록·조회수 저장을 거부했고, 기존 열람 기록과 조회수를 지웠어요."
        : "열람 기록·조회수 저장을 허용했어요.",
    );
  };

  const resetHistory = () => {
    clearReadingHistory();
    setNotice("이 브라우저에 저장된 열람 기록과 조회수를 초기화했어요.");
  };

  return (
    <section className="space-y-4 rounded-xl border border-border bg-muted/40 p-5" data-testid="consent-controls">
      <div className="space-y-1">
        <h3 className="text-base font-bold text-foreground">브라우저 열람 기록·조회수 설정</h3>
        <p className="text-sm text-muted-foreground" data-testid="consent-status">
          현재 상태: <b className="text-foreground">{statusText}</b>
        </p>
        <p className="text-xs text-muted-foreground">
          저장된 이어 읽기 기록 {lastReadCount}건 · 조회수 항목 {viewCount}건
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => choose("accepted")}
          className={`px-4 py-2 rounded-lg text-sm font-bold transition ${
            consent === "accepted"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-background border border-border text-foreground hover:bg-muted"
          }`}
        >
          열람 기록 허용
        </button>
        <button
          type="button"
          onClick={() => choose("declined")}
          className={`px-4 py-2 rounded-lg text-sm font-bold transition ${
            consent === "declined"
              ? "bg-foreground text-background shadow-sm"
              : "bg-background border border-border text-foreground hover:bg-muted"
          }`}
        >
          열람 기록 거부
        </button>
        <button
          type="button"
          onClick={resetHistory}
          className="px-4 py-2 rounded-lg text-sm font-medium bg-background border border-border text-muted-foreground hover:text-foreground transition"
        >
          열람 기록·조회수 초기화
        </button>
      </div>
      {notice && (
        <p className="text-xs text-primary font-medium" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
