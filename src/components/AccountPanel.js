"use client";
// 스튜디오의 계정 칸: 비밀번호 바꾸기와 계정 지우기
import { useState } from "react";
import { changePassword, deleteAccount, passwordRules } from "@/lib/account";
import { clearAccountAgentData } from "@/lib/agent-storage.mjs";
import { deleteImages } from "@/lib/imagestore";
import { KEYS, readJSON } from "@/lib/store";

const btn = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-muted text-muted-foreground hover:text-foreground`;
const field = "w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none";

function fmt(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
}

export default function AccountPanel({ user, myWorks, setToast, onDeleted }) {
  const [open, setOpen] = useState(null); // "password" | "delete"
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [withWorks, setWithWorks] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const rules = passwordRules(next, user.email);
  const accounts = readJSON(KEYS.accounts, {});
  const acc = accounts && typeof accounts === "object" ? accounts[user.email] : null;

  const reset = (which) => {
    setOpen(open === which ? null : which);
    setCur("");
    setNext("");
    setAgain("");
    setMsg("");
    setConfirmText("");
  };

  const savePassword = async () => {
    setMsg("");
    if (next !== again) return setMsg("새 비밀번호 확인이 맞지 않아요.");
    setBusy(true);
    try {
      await changePassword(user.email, cur, next);
      setToast("비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요.");
      reset(null);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setMsg("");
    if (confirmText.trim() !== "계정 지우기") return setMsg("확인 칸에 ‘계정 지우기’라고 써 주세요.");
    setBusy(true);
    try {
      const { removed } = await deleteAccount(user.email, cur, { withWorks });
      clearAccountAgentData(user, removed.map((n) => n.id));
      for (const n of removed) await deleteImages(`${n.id}/`).catch(() => {});
      onDeleted?.();
    } catch (e) {
      setMsg(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="account-panel">
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">이메일</dt>
        <dd className="break-all font-medium">{user.email}</dd>
        <dt className="text-muted-foreground">필명</dt>
        <dd className="font-medium">{user.name}</dd>
        {acc?.created && (
          <>
            <dt className="text-muted-foreground">만든 날</dt>
            <dd>{fmt(acc.created)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">연재 작품</dt>
        <dd>{myWorks}편</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnMuted} onClick={() => reset("password")} aria-expanded={open === "password"}>
          비밀번호 바꾸기
        </button>
        <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => reset("delete")} aria-expanded={open === "delete"}>
          계정 지우기
        </button>
      </div>

      {open === "password" && (
        <div className="space-y-3 rounded-xl border border-border bg-muted/50 p-4" data-testid="change-password">
          <input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="지금 비밀번호" className={field} aria-label="지금 비밀번호" />
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="새 비밀번호" className={field} aria-label="새 비밀번호" />
          <ul className="flex flex-wrap gap-x-3 text-xs">
            {rules.map((r) => (
              <li key={r.id} className={r.ok ? "text-emerald-600" : "text-muted-foreground"}>
                {r.ok ? "✓" : "·"} {r.label}
              </li>
            ))}
          </ul>
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="새 비밀번호 확인" className={field} aria-label="새 비밀번호 확인" />
          {msg && <p className="text-sm text-red-500" role="alert">{msg}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnMuted} onClick={() => reset(null)}>
              취소
            </button>
            <button type="button" className={btnPrimary} disabled={busy || !cur || !next} onClick={savePassword}>
              비밀번호 바꾸기
            </button>
          </div>
        </div>
      )}

      {open === "delete" && (
        <div className="space-y-3 rounded-xl border border-red-300 bg-red-50/50 p-4 dark:bg-red-950/20" data-testid="delete-account">
          <p className="text-sm">
            계정을 지우면 이 브라우저에서 다시 로그인할 수 없어요. 집필실 원고는 그대로 남아요.
          </p>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={withWorks} onChange={(e) => setWithWorks(e.target.checked)} />
            연재 작품 {myWorks}편도 함께 내리기 (끄면 주인 없는 작품으로 남아요)
          </label>
          <input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="비밀번호" className={field} aria-label="비밀번호" />
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="확인을 위해 ‘계정 지우기’라고 써 주세요" className={field} aria-label="확인 문구" />
          {msg && <p className="text-sm text-red-500" role="alert">{msg}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnMuted} onClick={() => reset(null)}>
              취소
            </button>
            <button type="button" className={`${btn} bg-red-500 text-white hover:opacity-90`} disabled={busy || !cur} onClick={remove}>
              계정 지우기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
