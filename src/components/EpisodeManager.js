"use client";
// 연재 중인 작품의 회차 관리: 순서 바꾸기, 고치기, 내리기, 새 회차 쓰기(웹소설), 컷 더하기·빼기(웹툰)
import { useRef, useState } from "react";
import Link from "next/link";
import ToonImage from "./ToonImage";
import { KEYS, readHref, readJSON, writeJSON } from "@/lib/store";
import { toParagraphs } from "@/lib/agent";
import { checkText, fixAll } from "@/lib/spell";
import { deleteImage, deleteImages, putImage, resizeToWidth } from "@/lib/imagestore";

const btn = "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-background border border-border text-muted-foreground hover:text-foreground`;
const field = "w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none";
const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

export const LABELS = ["", "프롤로그", "에필로그", "특별편", "외전", "공지"];

function today() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

// 문단 배열 ↔ 편집용 글 (문단 사이 빈 줄, 구분선은 * * *)
export function paragraphsToText(paragraphs = []) {
  return paragraphs.map((p) => (typeof p === "string" ? p : "* * *")).join("\n\n");
}
const bodyChars = (text) => text.replace(/\s/g, "").length;

// 저장소에서 최신 작품을 읽어 고친 뒤 다시 쓴다 (다른 칸에서 바뀐 것과 섞이지 않게)
function saveNovel(id, mutate) {
  const list = readJSON(KEYS.published, []);
  let out = null;
  const next = list.map((n) => {
    if (n.id !== id) return n;
    out = mutate(n);
    return out;
  });
  writeJSON(KEYS.published, next);
  return out;
}
const renumber = (eps) => eps.map((e, i) => ({ ...e, no: i + 1 }));

function NovelEditor({ novel, ep, onDone, setToast }) {
  const [title, setTitle] = useState(ep?.title || "");
  const [label, setLabel] = useState(ep?.label || "");
  const [body, setBody] = useState(ep ? paragraphsToText(ep.paragraphs) : "");
  const [comment, setComment] = useState(ep?.authorComment || "");
  const [autoSpell, setAutoSpell] = useState(true);
  const issues = checkText(body).length;

  const save = () => {
    const text = autoSpell ? fixAll(body) : body;
    const paragraphs = toParagraphs(text);
    if (!paragraphs.some((p) => typeof p === "string")) return setToast("본문을 써 주세요.");
    const fixedNote = autoSpell && text !== body ? " 맞춤법도 고쳤어요." : "";
    saveNovel(novel.id, (n) => {
      if (ep) {
        const eps = n.episodes.map((e) =>
          e.id === ep.id ? { ...e, title: title.trim() || e.title, label, paragraphs, authorComment: comment, charCount: bodyChars(text), editedAt: today() } : e,
        );
        return { ...n, episodes: eps, updatedAt: today() };
      }
      const no = n.episodes.length + 1;
      const fresh = {
        id: `${n.id}-s${Date.now().toString(36)}`,
        draftId: null,
        no,
        title: title.trim() || `${no}화`,
        label,
        paragraphs,
        authorComment: comment,
        charCount: bodyChars(text),
        views: 0,
        date: today(),
      };
      return { ...n, episodes: [...n.episodes, fresh], updatedAt: today() };
    });
    setToast(ep ? `‘${title.trim() || ep.title}’을 고쳤어요.${fixedNote}` : `새 회차를 연재했어요.${fixedNote}`);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-xl border border-primary/40 bg-background p-4" data-testid="episode-editor">
      <p className="text-sm font-bold">{ep ? `${ep.no}화 고치기` : `${novel.episodes.length + 1}화 새로 쓰기`}</p>
      {ep?.draftId != null && (
        <p className="text-[11px] text-amber-600">집필실 원고에서 온 회차예요. 집필실에서 다시 ‘업데이트’하면 여기서 고친 내용은 집필실 원고로 바뀌어요.</p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="회차 제목" className={field} />
        <select value={label} onChange={(e) => setLabel(e.target.value)} className={`${field} sm:w-36`} aria-label="회차 구분">
          {LABELS.map((l) => (
            <option key={l} value={l}>
              {l || "일반 회차"}
            </option>
          ))}
        </select>
      </div>
      <textarea
        rows={14}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={"본문을 쓰세요. 문단 사이는 빈 줄 하나로 띄우고, 장면 전환은 * * * 한 줄로 써요."}
        className={`${field} resize-y font-serif text-[15px] leading-7`}
        aria-label="본문"
      />
      <textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="작가의 말 (선택)" className={`${field} resize-y`} aria-label="작가의 말" />
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>{bodyChars(body).toLocaleString("en-US")}자</span>
        <span className={issues ? "text-red-500" : "text-emerald-600"}>{issues ? `맞춤법 확인 ${issues}곳` : "맞춤법 이상 없음"}</span>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={autoSpell} onChange={(e) => setAutoSpell(e.target.checked)} />
          저장할 때 맞춤법 자동 교정
        </label>
        <span className="ml-auto flex gap-2">
          <button type="button" className={btnMuted} onClick={onDone}>
            취소
          </button>
          <button type="button" className={btnPrimary} onClick={save}>
            {ep ? "고친 내용 저장" : "이 회차 연재하기"}
          </button>
        </span>
      </div>
    </div>
  );
}

function ToonEditor({ novel, ep, onDone, setToast }) {
  const [title, setTitle] = useState(ep.title || "");
  const [images, setImages] = useState(ep.images || []);
  const [removed, setRemoved] = useState([]);
  const [added, setAdded] = useState([]);
  const [busy, setBusy] = useState(null);
  const pick = useRef(null);

  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    setImages(next);
  };
  const drop = (i) => {
    setRemoved((r) => [...r, images[i]]);
    setImages(images.filter((_, k) => k !== i));
  };
  const addCuts = async (list) => {
    const files = [...list].filter((f) => IMG.test(f.name)).sort((a, b) => natural(a.name, b.name));
    if (!files.length) return;
    const keys = [];
    try {
      for (let i = 0; i < files.length; i++) {
        setBusy(`${i + 1}/${files.length}`);
        const key = `${novel.id}/${ep.id}/x${Date.now().toString(36)}${i}`;
        await putImage(key, await resizeToWidth(files[i]));
        keys.push(`idb:${key}`);
      }
    } catch (e) {
      setToast(e.message.includes("Quota") ? "브라우저 저장 공간이 모자라요." : e.message);
    }
    setAdded((a) => [...a, ...keys]);
    setImages((im) => [...im, ...keys]);
    setBusy(null);
    if (pick.current) pick.current.value = "";
  };
  const cancel = async () => {
    for (const src of added) await deleteImage(src.slice(4)).catch(() => {});
    onDone();
  };
  const save = async () => {
    if (!images.length) return setToast("컷이 한 장은 있어야 해요. 회차를 없애려면 ‘내리기’를 눌러 주세요.");
    for (const src of removed) if (src.startsWith("idb:")) await deleteImage(src.slice(4)).catch(() => {});
    saveNovel(novel.id, (n) => ({
      ...n,
      updatedAt: today(),
      episodes: n.episodes.map((e) => (e.id === ep.id ? { ...e, title: title.trim() || e.title, images, alt: undefined, editedAt: today() } : e)),
    }));
    setToast(`${ep.no}화를 고쳤어요 (컷 ${images.length}장).`);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-xl border border-primary/40 bg-background p-4" data-testid="episode-editor">
      <p className="text-sm font-bold">{ep.no}화 고치기</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="회차 제목" className={field} />
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {images.map((src, i) => (
          <li key={src} className="relative overflow-hidden rounded-md border border-border bg-muted">
            <div className="aspect-[3/4] overflow-hidden">
              <ToonImage src={src} alt={`${i + 1}번째 컷`} eager className="h-full object-cover" />
            </div>
            <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] font-bold text-white">{i + 1}</span>
            <div className="flex justify-between bg-card px-1 py-0.5 text-xs">
              <button type="button" aria-label={`${i + 1}번째 컷 앞으로`} disabled={i === 0} onClick={() => move(i, -1)} className="px-1 disabled:opacity-30">
                ←
              </button>
              <button type="button" aria-label={`${i + 1}번째 컷 빼기`} onClick={() => drop(i)} className="px-1 text-red-500">
                ✕
              </button>
              <button type="button" aria-label={`${i + 1}번째 컷 뒤로`} disabled={i === images.length - 1} onClick={() => move(i, 1)} className="px-1 disabled:opacity-30">
                →
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <input ref={pick} type="file" accept="image/*" multiple hidden data-testid="add-cuts" onChange={(e) => addCuts(e.target.files)} />
        <button type="button" className={btnMuted} disabled={!!busy} onClick={() => pick.current?.click()}>
          {busy ? `넣는 중 ${busy}` : "＋ 컷 더하기"}
        </button>
        <span>컷 {images.length}장 · 더한 컷은 맨 뒤에 붙어요.</span>
        <span className="ml-auto flex gap-2">
          <button type="button" className={btnMuted} onClick={cancel}>
            취소
          </button>
          <button type="button" className={btnPrimary} disabled={!!busy} onClick={save}>
            고친 내용 저장
          </button>
        </span>
      </div>
    </div>
  );
}

export default function EpisodeManager({ novel, setToast }) {
  const [editing, setEditing] = useState(null); // 회차 id 또는 "new"
  const isToon = novel.kind === "웹툰" || novel.episodes.some((e) => e.images?.length);
  const eps = novel.episodes;

  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= eps.length) return;
    saveNovel(novel.id, (n) => {
      const next = [...n.episodes];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...n, episodes: renumber(next) };
    });
  };
  const remove = async (ep) => {
    if (!window.confirm(`${ep.no}화 ‘${ep.title}’을 내릴까요? 되돌릴 수 없어요.`)) return;
    if (ep.images?.length) await deleteImages(`${novel.id}/${ep.id}/`).catch(() => {});
    saveNovel(novel.id, (n) => ({ ...n, episodes: renumber(n.episodes.filter((e) => e.id !== ep.id)) }));
    setToast(`${ep.no}화를 내렸어요.`);
  };
  const editingEp = eps.find((e) => e.id === editing);

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/50 p-4" data-testid="episode-manager">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">회차 관리 · {eps.length}화</p>
        {!isToon && editing !== "new" && (
          <button type="button" className={btnPrimary} onClick={() => setEditing("new")}>
            ＋ 새 회차 쓰기
          </button>
        )}
        {isToon && <p className="text-[11px] text-muted-foreground">새 회차는 아래 ‘웹툰 올리기’에서 올려요.</p>}
      </div>
      {editing === "new" && <NovelEditor novel={novel} onDone={() => setEditing(null)} setToast={setToast} />}
      {editingEp &&
        (editingEp.images?.length ? (
          <ToonEditor key={editingEp.id} novel={novel} ep={editingEp} onDone={() => setEditing(null)} setToast={setToast} />
        ) : (
          <NovelEditor key={editingEp.id} novel={novel} ep={editingEp} onDone={() => setEditing(null)} setToast={setToast} />
        ))}
      {eps.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">아직 회차가 없어요.</p>
      ) : (
        <ol className="max-h-[28rem] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {eps.map((ep, i) => (
            <li key={ep.id} className={`px-3 py-2 ${editing === ep.id ? "bg-primary/10" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-8 shrink-0 text-xs font-bold text-muted-foreground">{ep.no}화</span>
                <span className="min-w-0 flex-1 truncate">
                  {ep.label && <span className="mr-1 text-[10px] font-bold text-primary">[{ep.label}]</span>}
                  {ep.title}
                  <span className="ml-2 text-[11px] text-muted-foreground">
                    {ep.images?.length ? `컷 ${ep.images.length}장` : `${(ep.charCount || bodyChars(paragraphsToText(ep.paragraphs))).toLocaleString("en-US")}자`}
                    {ep.ai ? " · AI" : ""}
                    {ep.draftId != null ? " · 집필실" : ""} · {ep.date}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <button type="button" className={btnMuted} aria-label={`${ep.no}화 위로`} disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button type="button" className={btnMuted} aria-label={`${ep.no}화 아래로`} disabled={i === eps.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <Link href={readHref(novel, ep)} className={btnMuted}>
                    보기
                  </Link>
                  <button type="button" className={btnMuted} onClick={() => setEditing(editing === ep.id ? null : ep.id)} aria-pressed={editing === ep.id}>
                    고치기
                  </button>
                  <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => remove(ep)}>
                    내리기
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
