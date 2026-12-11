"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockIcon } from "@/components/Icons";
import { KEYS, readJSON, writeJSON } from "@/lib/store";

async function hash(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 작가 계정은 서버 없이 이 브라우저에만 저장된다.
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const signIn = async (create) => {
    setMsg("");
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setMsg("이메일 주소를 확인해 주세요.");
    if (password.length < 6) return setMsg("비밀번호는 6자 이상이어야 해요.");
    setBusy(true);
    const accounts = readJSON(KEYS.accounts, {});
    const h = await hash(`${mail}:${password}`);
    if (create) {
      if (accounts[mail]) {
        setBusy(false);
        return setMsg("이미 있는 계정이에요. 로그인을 눌러 주세요.");
      }
      accounts[mail] = { hash: h, name: mail.split("@")[0], created: Date.now() };
      writeJSON(KEYS.accounts, accounts);
    } else if (!accounts[mail] || accounts[mail].hash !== h) {
      setBusy(false);
      return setMsg(accounts[mail] ? "비밀번호가 맞지 않아요." : "계정이 없어요. 계정 만들기를 눌러 주세요.");
    }
    writeJSON(KEYS.user, { email: mail, name: accounts[mail].penName || accounts[mail].name });
    router.push("/studio/");
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md p-8 rounded-2xl bg-card border border-border shadow-xl">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 text-primary mb-4">
            <LockIcon size={24} />
          </div>
          <h1 className="text-2xl font-bold">로그인</h1>
          <p className="text-sm text-muted-foreground">작품을 관리하려면 로그인하세요</p>
        </div>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            signIn(false);
          }}
        >
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-1">
              이메일
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello@example.com"
              className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none transition"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-1">
              비밀번호
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none transition"
            />
          </div>
          {msg && <p className="text-sm text-red-500">{msg}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:opacity-90 transition disabled:opacity-50"
          >
            로그인
          </button>
          <div className="text-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => signIn(true)}
              className="text-sm text-muted-foreground hover:text-foreground underline disabled:opacity-50"
            >
              계정 만들기
            </button>
            <p className="text-xs text-muted-foreground mt-2">
              *처음이라면 이메일과 비밀번호를 적고 계정 만들기를 눌러 주세요. (이 브라우저에 저장돼요)
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
