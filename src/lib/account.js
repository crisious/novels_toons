"use client";
// 작가 계정: 서버 없이 이 브라우저에만 저장한다.
// 비밀번호는 그대로 두지 않고, 계정마다 다른 소금값(salt)을 섞어 PBKDF2로 여러 번 돌린 값만 남긴다.
// 예전 방식(소금 없는 SHA-256)으로 만든 계정은 로그인에 성공하는 순간 새 방식으로 바꿔 둔다.
import { KEYS, readJSON, writeJSON } from "./storage-core.mjs";

const ITER = 120000;
const enc = (s) => new TextEncoder().encode(s);
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

async function sha256(text) {
  return hex(await crypto.subtle.digest("SHA-256", enc(text)));
}
async function pbkdf2(password, salt, iterations = ITER) {
  const key = await crypto.subtle.importKey("raw", enc(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc(salt), iterations }, key, 256);
  return hex(bits);
}
const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

export const normalizeEmail = (s) => String(s || "").trim().toLowerCase();
export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

// 새 비밀번호 규칙: 8자 이상, 글자와 숫자를 섞기, 이메일과 다르게
export function passwordRules(pw, email = "") {
  return [
    { id: "len", label: "8자 이상", ok: pw.length >= 8 },
    { id: "mix", label: "영문·한글과 숫자를 함께", ok: /\d/.test(pw) && /[^\d\s]/.test(pw) },
    { id: "email", label: "이메일과 다르게", ok: !!pw && pw.toLowerCase() !== normalizeEmail(email) && pw.toLowerCase() !== normalizeEmail(email).split("@")[0] },
  ];
}
export const passwordOk = (pw, email) => passwordRules(pw, email).every((r) => r.ok);

export function penNameProblem(name) {
  const n = String(name || "").trim();
  if (!n) return "필명을 넣어 주세요.";
  if (n.length > 20) return "필명은 20자까지 쓸 수 있어요.";
  return "";
}

export const listAccounts = () => readJSON(KEYS.accounts, {});

async function verify(acc, mail, password) {
  if (!acc) return false;
  if (acc.algo === "pbkdf2") return (await pbkdf2(password, acc.salt, acc.iter || ITER)) === acc.hash;
  return (await sha256(`${mail}:${password}`)) === acc.hash; // 예전 방식
}
async function sealed(password) {
  const salt = newSalt();
  return { algo: "pbkdf2", salt, iter: ITER, hash: await pbkdf2(password, salt) };
}
function startSession(mail, acc) {
  const user = { email: mail, name: acc.penName || acc.name, since: Date.now() };
  writeJSON(KEYS.user, user);
  return user;
}

export async function createAccount({ email, password, penName }) {
  const mail = normalizeEmail(email);
  if (!isEmail(mail)) throw new Error("이메일 주소를 확인해 주세요.");
  const accounts = listAccounts();
  if (accounts[mail]) throw new Error("이미 있는 계정이에요. 로그인해 주세요.");
  if (!passwordOk(password, mail)) throw new Error("비밀번호 규칙을 지켜 주세요.");
  const p = penNameProblem(penName);
  if (p) throw new Error(p);
  const acc = { ...(await sealed(password)), name: mail.split("@")[0], penName: penName.trim(), created: Date.now() };
  writeJSON(KEYS.accounts, { ...listAccounts(), [mail]: acc });
  return startSession(mail, acc);
}

export async function signIn({ email, password }) {
  const mail = normalizeEmail(email);
  if (!isEmail(mail)) throw new Error("이메일 주소를 확인해 주세요.");
  if (!password) throw new Error("비밀번호를 넣어 주세요.");
  const accounts = listAccounts();
  const acc = accounts[mail];
  if (!acc) throw new Error("이 브라우저에 없는 계정이에요. 처음이라면 계정 만들기를 눌러 주세요.");
  if (!(await verify(acc, mail, password))) throw new Error("비밀번호가 맞지 않아요.");
  let next = { ...acc, lastLogin: Date.now() };
  if (acc.algo !== "pbkdf2") next = { ...next, ...(await sealed(password)) };
  writeJSON(KEYS.accounts, { ...listAccounts(), [mail]: next });
  return startSession(mail, next);
}

export function signOut() {
  writeJSON(KEYS.user, null);
}

export async function changePassword(email, current, next) {
  const mail = normalizeEmail(email);
  const acc = listAccounts()[mail];
  if (!(await verify(acc, mail, current))) throw new Error("지금 비밀번호가 맞지 않아요.");
  if (!passwordOk(next, mail)) throw new Error("새 비밀번호 규칙을 지켜 주세요.");
  if (current === next) throw new Error("지금과 다른 비밀번호를 골라 주세요.");
  writeJSON(KEYS.accounts, { ...listAccounts(), [mail]: { ...acc, ...(await sealed(next)), changed: Date.now() } });
}

export function setPenName(email, name) {
  const mail = normalizeEmail(email);
  const accounts = listAccounts();
  if (accounts[mail]) writeJSON(KEYS.accounts, { ...accounts, [mail]: { ...accounts[mail], penName: name } });
  const user = readJSON(KEYS.user, null);
  if (user?.email === mail) writeJSON(KEYS.user, { ...user, name });
}

// 계정 지우기. withWorks면 내 연재 작품도 내린다(아니면 주인 없는 작품으로 남아 다른 계정이 가져갈 수 있다).
export async function deleteAccount(email, password, { withWorks = false } = {}) {
  const mail = normalizeEmail(email);
  const accounts = listAccounts();
  if (!(await verify(accounts[mail], mail, password))) throw new Error("비밀번호가 맞지 않아요.");
  const list = readJSON(KEYS.published, []);
  const mine = list.filter((n) => n.owner === mail);
  const strip = ({ owner: _owner, ...n }) => n;
  writeJSON(KEYS.published, withWorks ? list.filter((n) => n.owner !== mail) : list.map((n) => (n.owner === mail ? strip(n) : n)));
  const { [mail]: _gone, ...others } = accounts;
  writeJSON(KEYS.accounts, others);
  signOut();
  return { removed: withWorks ? mine : [] };
}
