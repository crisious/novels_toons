"use client";
// 연재 중인 작품의 회차 관리: 순서 바꾸기, 고치기, 내리기, 새 회차 쓰기(웹소설), 컷 더하기·빼기(웹툰)
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ToonImage from "./ToonImage";
import { KEYS, readHref, readJSON, writeJSON } from "@/lib/store";
import { toParagraphs } from "@/lib/agent";
import { checkText, fixAll } from "@/lib/spell";
import { coverFromBlob, deleteImage, deleteImages, getImage, putImage, resizeToWidth } from "@/lib/imagestore";
import { DAY_MS, WEEK_MS, formatPublishAt, isEpisodeScheduled } from "@/lib/schedule.mjs";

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
  const ok = writeJSON(KEYS.published, next);
  return { ok, novel: out };
}
const renumber = (eps) => eps.map((e, i) => ({ ...e, no: i + 1 }));

function readSessionDraft(key) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionDraft(key, data) {
  if (typeof window === "undefined") return;
  try {
    if (data == null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

function NovelEditor({ novel, ep, onDone, onDirtyChange, setToast }) {
  const draftKey = `mn_ep_draft:${novel.id}:${ep?.id || "new"}`;
  const initTitle = ep?.title || "";
  const initLabel = ep?.label || "";
  const initBody = ep ? paragraphsToText(ep.paragraphs) : "";
  const initComment = ep?.authorComment || "";

  const [restored, setRestored] = useState(false);
  const [title, setTitle] = useState(initTitle);
  const [label, setLabel] = useState(initLabel);
  const [body, setBody] = useState(initBody);
  const [comment, setComment] = useState(initComment);
  const [scheduleOption, setScheduleOption] = useState(() => (isEpisodeScheduled(ep) ? "keep" : "immediate"));
  const [autoSpell, setAutoSpell] = useState(true);
  const loadedDraft = useRef(false);

  // 마운트 시 sessionStorage에 임시 보관된 초안이 있으면 복원한다
  useEffect(() => {
    if (loadedDraft.current) return;
    loadedDraft.current = true;
    const saved = readSessionDraft(draftKey);
    if (!saved) return;
    const changed =
      (saved.title ?? initTitle) !== initTitle ||
      (saved.label ?? initLabel) !== initLabel ||
      (saved.body ?? initBody) !== initBody ||
      (saved.comment ?? initComment) !== initComment;
    if (changed) {
      setTitle(saved.title ?? initTitle);
      setLabel(saved.label ?? initLabel);
      setBody(saved.body ?? initBody);
      setComment(saved.comment ?? initComment);
      setRestored(true);
    }
  }, [draftKey, initTitle, initLabel, initBody, initComment]);

  const isDirty = title !== initTitle || label !== initLabel || body !== initBody || comment !== initComment;
  const issues = checkText(body).length;

  // 미저장 변경 상태를 부모와 동기화하고 sessionStorage에 임시 초안을 자동 보관한다
  useEffect(() => {
    onDirtyChange?.(isDirty);
    if (!loadedDraft.current) return;
    if (isDirty) {
      writeSessionDraft(draftKey, { title, label, body, comment, savedAt: Date.now() });
    } else {
      writeSessionDraft(draftKey, null);
    }
  }, [draftKey, title, label, body, comment, isDirty, onDirtyChange]);

  // 브라우저 탭 닫기/새로고침 이탈 보호
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const discardDraft = () => {
    setTitle(initTitle);
    setLabel(initLabel);
    setBody(initBody);
    setComment(initComment);
    setRestored(false);
    writeSessionDraft(draftKey, null);
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm("저장하지 않은 변경 사항이 있어요. 닫고 임시 초안을 버릴까요?")) return;
    writeSessionDraft(draftKey, null);
    onDirtyChange?.(false);
    onDone();
  };

  const save = () => {
    const text = autoSpell ? fixAll(body) : body;
    const paragraphs = toParagraphs(text);
    if (!paragraphs.some((p) => typeof p === "string")) return setToast("본문을 써 주세요.");
    const fixedNote = autoSpell && text !== body ? " 맞춤법도 고쳤어요." : "";
    const nextPublishAt =
      scheduleOption === "keep"
        ? ep?.publishAt ?? null
        : scheduleOption === "daily"
          ? Date.now() + DAY_MS
          : scheduleOption === "weekly"
            ? Date.now() + WEEK_MS
            : null;
    const { ok } = saveNovel(novel.id, (n) => {
      if (ep) {
        const eps = n.episodes.map((e) =>
          e.id === ep.id
            ? {
                ...e,
                title: title.trim() || e.title,
                label,
                paragraphs,
                authorComment: comment,
                charCount: bodyChars(text),
                editedAt: today(),
                publishAt: nextPublishAt,
              }
            : e,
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
        ...(nextPublishAt ? { publishAt: nextPublishAt } : {}),
      };
      return { ...n, episodes: [...n.episodes, fresh], updatedAt: today() };
    });
    if (!ok) return;
    writeSessionDraft(draftKey, null);
    onDirtyChange?.(false);
    setToast(ep ? `‘${title.trim() || ep.title}’을 고쳤어요.${fixedNote}` : `새 회차를 연재했어요.${fixedNote}`);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-xl border border-primary/40 bg-background p-4" data-testid="episode-editor">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">{ep ? `${ep.no}화 고치기` : `${novel.episodes.length + 1}화 새로 쓰기`}</p>
        {isDirty && <span className="text-[11px] font-medium text-amber-600">임시 초안 자동 보관 중</span>}
      </div>
      {restored && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300" data-testid="draft-restored-banner">
          <span>저장하지 않고 닫았던 임시 초안을 불러왔어요.</span>
          <button type="button" className="underline font-bold" onClick={discardDraft}>
            원본으로 되돌리기
          </button>
        </div>
      )}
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
        <label className="flex items-center gap-1.5">
          공개
          <select
            value={scheduleOption}
            onChange={(e) => setScheduleOption(e.target.value)}
            aria-label="회차 공개 일정"
            data-testid="episode-schedule-select"
            className="rounded-lg border border-input bg-background px-2 py-1 text-xs"
          >
            {isEpisodeScheduled(ep) && <option value="keep">기존 예약 유지 ({formatPublishAt(ep.publishAt)})</option>}
            <option value="immediate">즉시 공개</option>
            <option value="daily">24시간 후 예약</option>
            <option value="weekly">7일 후 예약</option>
          </select>
        </label>
        <span className="ml-auto flex gap-2">
          <button type="button" className={btnMuted} onClick={handleCancel}>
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
  const [cuts, setCuts] = useState(() => (ep.images || []).map((src, i) => ({ src, alt: ep.alt?.[i] || "" })));
  const [removed, setRemoved] = useState([]);
  const [added, setAdded] = useState([]);
  const [busy, setBusy] = useState(null);
  const pick = useRef(null);

  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= cuts.length) return;
    const next = [...cuts];
    [next[i], next[j]] = [next[j], next[i]];
    setCuts(next);
  };
  const drop = (i) => {
    setRemoved((r) => [...r, cuts[i].src]);
    setCuts(cuts.filter((_, k) => k !== i));
  };
  const updateAlt = (i, value) => {
    setCuts((prev) => prev.map((c, k) => (k === i ? { ...c, alt: value } : c)));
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
    setCuts((prev) => [...prev, ...keys.map((src) => ({ src, alt: "" }))]);
    setBusy(null);
    if (pick.current) pick.current.value = "";
  };
  const cancel = async () => {
    for (const src of added) await deleteImage(src.slice(4)).catch(() => {});
    onDone();
  };
  const save = async () => {
    if (!cuts.length) return setToast("컷이 한 장은 있어야 해요. 회차를 없애려면 ‘내리기’를 눌러 주세요.");
    for (const src of removed) if (src.startsWith("idb:")) await deleteImage(src.slice(4)).catch(() => {});
    const nextImages = cuts.map((c) => c.src);
    const nextAlt = cuts.map((c) => c.alt.trim());
    const hasAlt = nextAlt.some(Boolean);
    const { ok } = saveNovel(novel.id, (n) => ({
      ...n,
      updatedAt: today(),
      episodes: n.episodes.map((e) =>
        e.id === ep.id
          ? {
              ...e,
              title: title.trim() || e.title,
              images: nextImages,
              ...(hasAlt ? { alt: nextAlt } : { alt: undefined }),
              editedAt: today(),
            }
          : e,
      ),
    }));
    if (!ok) return;
    setToast(`${ep.no}화를 고쳤어요 (컷 ${cuts.length}장).`);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-xl border border-primary/40 bg-background p-4" data-testid="episode-editor">
      <p className="text-sm font-bold">{ep.no}화 고치기</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="회차 제목" className={field} />
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
        {cuts.map((cut, i) => (
          <li key={cut.src} className="relative overflow-hidden rounded-md border border-border bg-muted">
            <div className="aspect-[3/4] overflow-hidden">
              <ToonImage src={cut.src} alt={cut.alt || `${i + 1}번째 컷`} eager className="h-full object-cover" />
            </div>
            <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] font-bold text-white">{i + 1}</span>
            <div className="flex justify-between bg-card px-1 py-0.5 text-xs">
              <button type="button" aria-label={`${i + 1}번째 컷 앞으로`} disabled={i === 0} onClick={() => move(i, -1)} className="px-1 disabled:opacity-30">
                ←
              </button>
              <button type="button" aria-label={`${i + 1}번째 컷 빼기`} onClick={() => drop(i)} className="px-1 text-red-500">
                ✕
              </button>
              <button type="button" aria-label={`${i + 1}번째 컷 뒤로`} disabled={i === cuts.length - 1} onClick={() => move(i, 1)} className="px-1 disabled:opacity-30">
                →
              </button>
            </div>
            <input
              value={cut.alt}
              onChange={(e) => updateAlt(i, e.target.value)}
              placeholder="컷 설명 (선택)"
              aria-label={`${i + 1}번째 컷 설명`}
              className="w-full border-t border-border bg-background px-1.5 py-1 text-[11px] outline-none focus:bg-muted/40"
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <input ref={pick} type="file" accept="image/*" multiple hidden data-testid="add-cuts" onChange={(e) => addCuts(e.target.files)} />
        <button type="button" className={btnMuted} disabled={!!busy} onClick={() => pick.current?.click()}>
          {busy ? `넣는 중 ${busy}` : "＋ 컷 더하기"}
        </button>
        <span>컷 {cuts.length}장 · 더한 컷은 맨 뒤에 붙어요.</span>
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
  const dirtyRef = useRef(false);
  const isToon = novel.kind === "웹툰" || novel.episodes.some((e) => e.images?.length);
  const eps = novel.episodes;

  const setDirty = useRef((v) => {
    dirtyRef.current = !!v;
  }).current;

  const switchEditing = (nextTarget) => {
    if (editing && dirtyRef.current && nextTarget !== editing) {
      if (!window.confirm("저장하지 않은 변경 사항이 있어요. 다른 화면으로 이동할까요?")) return;
    }
    if (editing && nextTarget === editing && dirtyRef.current) {
      if (!window.confirm("저장하지 않은 변경 사항이 있어요. 편집기를 닫을까요?")) return;
    }
    dirtyRef.current = false;
    setEditing(nextTarget === editing ? null : nextTarget);
  };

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
    const remaining = renumber(eps.filter((e) => e.id !== ep.id));
    let nextCover = novel.coverImage;
    if (isToon && !novel.coverEdited && ep.no === 1) {
      const firstImg = remaining[0]?.images?.[0];
      if (firstImg?.startsWith("idb:")) {
        try {
          const blob = await getImage(firstImg.slice(4));
          nextCover = blob ? await coverFromBlob(blob) : null;
        } catch {
          nextCover = null;
        }
      } else {
        nextCover = remaining.length === 0 ? null : nextCover;
      }
    }
    const { ok } = saveNovel(novel.id, (n) => ({
      ...n,
      coverImage: nextCover,
      updatedAt: today(),
      episodes: renumber(n.episodes.filter((e) => e.id !== ep.id)),
    }));
    if (ok) {
      if (editing === ep.id) setEditing(null);
      setToast(`${ep.no}화를 내렸어요.`);
    }
  };
  const publishNow = (ep) => {
    const { ok } = saveNovel(novel.id, (n) => ({
      ...n,
      updatedAt: today(),
      episodes: n.episodes.map((e) => (e.id === ep.id ? { ...e, publishAt: null } : e)),
    }));
    if (ok) setToast(`${ep.no}화 ‘${ep.title}’을 즉시 공개로 전환했어요.`);
  };
  const editingEp = eps.find((e) => e.id === editing);

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/50 p-4" data-testid="episode-manager">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">회차 관리 · {eps.length}화</p>
        {!isToon && editing !== "new" && (
          <button type="button" className={btnPrimary} onClick={() => switchEditing("new")}>
            ＋ 새 회차 쓰기
          </button>
        )}
        {isToon && <p className="text-[11px] text-muted-foreground">새 회차는 아래 ‘웹툰 올리기’에서 올려요.</p>}
      </div>
      {editing === "new" && <NovelEditor novel={novel} onDone={() => setEditing(null)} onDirtyChange={setDirty} setToast={setToast} />}
      {editingEp &&
        (editingEp.images?.length ? (
          <ToonEditor key={editingEp.id} novel={novel} ep={editingEp} onDone={() => setEditing(null)} setToast={setToast} />
        ) : (
          <NovelEditor key={editingEp.id} novel={novel} ep={editingEp} onDone={() => setEditing(null)} onDirtyChange={setDirty} setToast={setToast} />
        ))}
      {eps.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">아직 회차가 없어요.</p>
      ) : (
        <ol className="max-h-[28rem] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {eps.map((ep, i) => {
            const scheduled = isEpisodeScheduled(ep);
            return (
              <li key={ep.id} className={`px-3 py-2 ${editing === ep.id ? "bg-primary/10" : ""}`}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="w-8 shrink-0 text-xs font-bold text-muted-foreground">{ep.no}화</span>
                  <span className="min-w-0 flex-1 truncate">
                    {ep.label && <span className="mr-1 text-[10px] font-bold text-primary">[{ep.label}]</span>}
                    {ep.title}
                    {scheduled && (
                      <span
                        className="ml-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                        data-testid="scheduled-badge"
                      >
                        예약 · {formatPublishAt(ep.publishAt)}
                      </span>
                    )}
                    <span className="ml-2 text-[11px] text-muted-foreground">
                      {ep.images?.length ? `컷 ${ep.images.length}장` : `${(ep.charCount || bodyChars(paragraphsToText(ep.paragraphs))).toLocaleString("en-US")}자`}
                      {ep.ai ? " · AI" : ""}
                      {ep.draftId != null ? " · 집필실" : ""} · {ep.date}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {scheduled && (
                      <button
                        type="button"
                        className={btnPrimary}
                        onClick={() => publishNow(ep)}
                        data-testid="publish-now-btn"
                      >
                        즉시 공개
                      </button>
                    )}
                    <button type="button" className={btnMuted} aria-label={`${ep.no}화 위로`} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑
                    </button>
                    <button type="button" className={btnMuted} aria-label={`${ep.no}화 아래로`} disabled={i === eps.length - 1} onClick={() => move(i, 1)}>
                      ↓
                    </button>
                    <Link href={readHref(novel, ep)} className={btnMuted}>
                      보기
                    </Link>
                    <button type="button" className={btnMuted} onClick={() => switchEditing(ep.id)} aria-pressed={editing === ep.id}>
                      고치기
                    </button>
                    <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => remove(ep)}>
                      내리기
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
