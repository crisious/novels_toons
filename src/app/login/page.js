"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LockIcon, PenIcon } from "@/components/Icons";
import { useUser } from "@/lib/store";
import { createAccount, isEmail, listAccounts, normalizeEmail, passwordOk, passwordRules, penNameProblem, signIn, signOut } from "@/lib/account";

const field = "w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none transition";

// 로그인한 뒤 갈 곳 (?next=/studio/ 처럼 사이트 안 주소만 받는다)
function nextPath() {
  if (typeof window === "undefined") return "/studio/";
  const n = new URLSearchParams(window.location.search).get("next") || "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/studio/";
}

function PasswordInput({ id, value, onChange, autoComplete, placeholder = "••••••••", show, onToggle, describedBy }) {
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-describedby={describedBy}
        className={`${field} pr-16`}
      />
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"}
        >
          {show ? "숨기기" : "보기"}
        </button>
      )}
    </div>
  );
}

// 작가 계정은 서버 없이 이 브라우저에만 저장된다.
export default function LoginPage() {
  const router = useRouter();
  const [user, , ready] = useUser();
  const [mode, setMode] = useState("login"); // login | signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [penName, setPenName] = useState("");
  const [agree, setAgree] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [touchedPen, setTouchedPen] = useState(false);
  const signup = mode === "signup";

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "signup") setMode("signup");
  }, []);

  // 필명을 따로 고치지 않았다면 이메일 앞부분을 넣어 둔다
  useEffect(() => {
    if (signup && !touchedPen) setPenName(normalizeEmail(email).split("@")[0].slice(0, 20));
  }, [email, signup, touchedPen]);

  const switchMode = (m) => {
    setMode(m);
    setMsg("");
    setConfirm("");
  };

  const rules = passwordRules(password, email);
  const mail = normalizeEmail(email);
  const exists = signup && isEmail(mail) && !!listAccounts()[mail];

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    if (signup) {
      if (!isEmail(mail)) return setMsg("이메일 주소를 확인해 주세요.");
      if (exists) return setMsg("이미 이 브라우저에 있는 계정이에요. 로그인해 주세요.");
      const pen = penNameProblem(penName);
      if (pen) return setMsg(pen);
      if (!passwordOk(password, mail)) return setMsg("비밀번호 규칙을 모두 지켜 주세요.");
      if (password !== confirm) return setMsg("비밀번호 확인이 맞지 않아요.");
      if (!agree) return setMsg("운영 정책에 동의해 주세요.");
    }
    setBusy(true);
    try {
      if (signup) await createAccount({ email: mail, password, penName });
      else await signIn({ email: mail, password });
      const to = nextPath();
      router.push(signup ? `${to}${to.includes("?") ? "&" : "?"}welcome=1` : to);
    } catch (err) {
      setMsg(err.message);
      setBusy(false);
    }
  };

  if (!ready) return <main className="min-h-screen" />;

  // 이미 로그인한 상태
  if (user) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-background">
        <div className="w-full max-w-md p-8 rounded-2xl bg-card border border-border shadow-xl text-center space-y-4" data-testid="signed-in">
          <div className="inline-flex p-3 text-primary">
            <PenIcon size={24} />
          </div>
          <h1 className="text-2xl font-bold">이미 로그인돼 있어요</h1>
          <p className="text-sm text-muted-foreground">
            <b className="text-foreground">{user.name}</b> 작가님 ({user.email})
          </p>
          <Link href="/studio/" className="block w-full py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:opacity-90 transition">
            작가 스튜디오로 가기
          </Link>
          <button type="button" onClick={signOut} className="text-sm text-muted-foreground hover:text-foreground underline">
            로그아웃하고 다른 계정으로
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md p-8 rounded-2xl bg-card border border-border shadow-xl">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 text-primary mb-4">
            <LockIcon size={24} />
          </div>
          <h1 className="text-2xl font-bold">{signup ? "계정 만들기" : "로그인"}</h1>
          <p className="text-sm text-muted-foreground">{signup ? "작가 계정을 만들고 바로 연재를 시작하세요" : "작품을 관리하려면 로그인하세요"}</p>
        </div>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-1">
              이메일
            </label>
            <input
              id="email"
              type="email"
              autoComplete={signup ? "username" : "email"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello@example.com"
              className={field}
            />
            {exists && (
              <p className="mt-1 text-xs text-amber-600">
                이미 있는 계정이에요.{" "}
                <button type="button" className="underline" onClick={() => switchMode("login")}>
                  로그인하기
                </button>
              </p>
            )}
          </div>
          {signup && (
            <div>
              <label htmlFor="penname" className="block text-sm font-medium mb-1">
                필명
              </label>
              <input
                id="penname"
                value={penName}
                maxLength={20}
                onChange={(e) => {
                  setTouchedPen(true);
                  setPenName(e.target.value);
                }}
                placeholder="독자에게 보일 이름"
                className={field}
              />
              <p className="mt-1 text-xs text-muted-foreground">작품 페이지에 작가 이름으로 보여요. 나중에 스튜디오에서 바꿀 수 있어요.</p>
            </div>
          )}
          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-1">
              비밀번호
            </label>
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              autoComplete={signup ? "new-password" : "current-password"}
              show={show}
              onToggle={() => setShow(!show)}
              describedBy={signup ? "pw-rules" : undefined}
            />
            {signup && (
              <ul id="pw-rules" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs" data-testid="pw-rules">
                {rules.map((r) => (
                  <li key={r.id} className={r.ok ? "text-emerald-600" : "text-muted-foreground"}>
                    {r.ok ? "✓" : "·"} {r.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {signup && (
            <div>
              <label htmlFor="confirm" className="block text-sm font-medium mb-1">
                비밀번호 확인
              </label>
              <PasswordInput id="confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" show={show} />
              {confirm && confirm !== password && <p className="mt-1 text-xs text-red-500">위 비밀번호와 달라요.</p>}
            </div>
          )}
          {signup && (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <input id="agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              <span>
                <Link href="/policy/" className="underline" target="_blank">
                  운영 정책
                </Link>
                을 읽었고 동의해요. AI의 도움을 받은 작품에는 ‘AI 협업’ 표시를 달게 돼요.
              </span>
            </label>
          )}
          {msg && (
            <p className="text-sm text-red-500" role="alert">
              {msg}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:opacity-90 transition disabled:opacity-50"
          >
            {busy ? "잠시만요…" : signup ? "계정 만들기" : "로그인"}
          </button>
          <div className="text-center">
            {signup ? (
              <button type="button" disabled={busy} onClick={() => switchMode("login")} className="text-sm text-muted-foreground hover:text-foreground underline disabled:opacity-50">
                이미 계정이 있어요 · 로그인
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => switchMode("signup")} className="text-sm text-muted-foreground hover:text-foreground underline disabled:opacity-50">
                계정 만들기
              </button>
            )}
            <p className="text-xs text-muted-foreground mt-2">
              {signup
                ? "*계정은 이 브라우저에만 저장돼요. 비밀번호를 잊으면 되찾을 수 없으니 꼭 기억해 두세요."
                : "*처음이라면 계정 만들기를 눌러 주세요. (이 브라우저에 저장돼요)"}
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
