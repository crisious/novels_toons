"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GENRES } from "@/lib/novels";
import { KEYS, readJSON, writeJSON } from "@/lib/store";
import { coverFromBlob, deleteImages, getImage, putImage, resizeToWidth } from "@/lib/imagestore";
import { SCHEDULE_MODES, computeScheduledPublishTimes, formatPublishAt, isEpisodeScheduled } from "@/lib/schedule.mjs";

const btn = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-muted text-muted-foreground hover:text-foreground`;
const field = "w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none";
const NEW = "__new__";
const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;

// 파일 이름 자연 정렬 (2.jpg < 10.jpg)
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

// "ep03" / "03화" / "3" 같은 폴더 이름 → 회차 제목
function titleFromFolder(name, no) {
  const m = name.match(/^(?:ep|episode)?\s*0*(\d+)\s*(?:화|회)?$/i);
  if (m) return `${Number(m[1])}화`;
  return name.replace(/^0*\d+[\s._-]+/, "") || `${no}화`;
}

function today() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

export default function ToonUpload({ user, published, setToast }) {
  const toons = useMemo(() => published.filter((n) => n.kind === "웹툰"), [published]);
  const [target, setTarget] = useState(toons[0]?.id || NEW);
  const [work, setWork] = useState({ title: "", genres: [], synopsis: "" });
  const [epTitle, setEpTitle] = useState("");
  const [files, setFiles] = useState([]); // 한 회차의 컷
  const [groups, setGroups] = useState([]); // 폴더로 고른 여러 회차 [{ name, files }]
  const [scheduleMode, setScheduleMode] = useState("immediate");
  const [busy, setBusy] = useState(null); // { done, total }
  const one = useRef(null);
  const folder = useRef(null);
  const prevOwnerRef = useRef(user?.email || "");
  const prevCountRef = useRef(toons.length);

  // 계정 전환이나 웹툰 추가/삭제 시 대상 작품(target)을 즉시 유효한 목록으로 재동기화한다
  useEffect(() => {
    const owner = user?.email || "";
    const ownerChanged = prevOwnerRef.current !== owner;
    const hadNone = prevCountRef.current === 0 && toons.length > 0;
    prevOwnerRef.current = owner;
    prevCountRef.current = toons.length;

    if (ownerChanged) {
      setTarget(toons[0]?.id || NEW);
      return;
    }
    setTarget((prev) => {
      if (prev === NEW) {
        return hadNone && !work.title.trim() ? toons[0].id : NEW;
      }
      return toons.some((n) => n.id === prev) ? prev : toons[0]?.id || NEW;
    });
  }, [user?.email, toons, work.title]);

  const current = toons.find((n) => n.id === target);

  const pickOne = (list) => {
    setGroups([]);
    setFiles([...list].filter((f) => IMG.test(f.name)).sort((a, b) => natural(a.name, b.name)));
  };
  const pickFolder = (list) => {
    setFiles([]);
    const by = new Map();
    for (const f of [...list].filter((f) => IMG.test(f.name))) {
      const parts = (f.webkitRelativePath || f.name).split("/");
      const dir = parts.length > 2 ? parts[parts.length - 2] : parts[0];
      if (!by.has(dir)) by.set(dir, []);
      by.get(dir).push(f);
    }
    setGroups([...by.entries()].sort((a, b) => natural(a[0], b[0])).map(([name, fs]) => ({ name, files: fs.sort((a, b) => natural(a.name, b.name)) })));
  };

  const upload = async () => {
    const batches = groups.length ? groups : files.length ? [{ name: epTitle, files, single: true }] : [];
    if (!batches.length) return setToast("올릴 그림을 골라 주세요.");
    if (!current && !work.title.trim()) return setToast("새 웹툰 제목을 넣어 주세요.");

    const isNew = !current;
    const novelId = isNew ? `tw-${Date.now().toString(36)}` : current.id;
    const writtenPrefixes = [];

    try {
      const total = batches.reduce((s, b) => s + b.files.length, 0);
      let done = 0;
      setBusy({ done, total });

      const existing = isNew ? null : readJSON(KEYS.published, []).find((n) => n.id === novelId);
      if (!isNew && !existing) throw new Error("웹툰 작품을 찾지 못했어요.");
      const baseEpCount = existing ? existing.episodes.length : 0;
      let cover = existing?.coverImage || null;
      const scheduleTimes = computeScheduledPublishTimes(batches.length, { mode: scheduleMode, startAt: Date.now() });
      const added = [];

      // 1) 모든 컷 변환 및 IndexedDB 저장을 먼저 완료한다 (실패 시 0화 유령 작품이 남지 않게)
      for (let bi = 0; bi < batches.length; bi++) {
        const b = batches[bi];
        const no = baseEpCount + added.length + 1;
        const epId = `${novelId}-t${Date.now().toString(36)}${no}`;
        const epPrefix = `${novelId}/${epId}/`;
        writtenPrefixes.push(epPrefix);
        const images = [];
        for (let i = 0; i < b.files.length; i++) {
          const blob = await resizeToWidth(b.files[i]);
          const key = `${epPrefix}${String(i + 1).padStart(3, "0")}`;
          await putImage(key, blob);
          images.push(`idb:${key}`);
          if (!cover && i === 0) cover = await coverFromBlob(blob);
          setBusy({ done: ++done, total });
        }
        const publishAt = scheduleTimes[bi];
        added.push({
          id: epId,
          no,
          title: (b.single ? b.name.trim() : titleFromFolder(b.name, no)) || `${no}화`,
          images,
          views: 0,
          date: today(),
          ...(publishAt ? { publishAt } : {}),
        });
      }

      // 2) 이미지 저장이 모두 성공한 뒤에만 작품 생성 및 회차 반영을 저장소에 커밋한다
      const list = readJSON(KEYS.published, []);
      let updated;
      let nextList;
      if (isNew) {
        updated = {
          id: novelId,
          source: "writer",
          draftId: null,
          title: work.title.trim(),
          author: user?.name || "익명 작가",
          owner: user?.email,
          kind: "웹툰",
          genres: work.genres,
          views: 0,
          hue: Math.floor(Math.random() * 8),
          adult: false,
          aiAssisted: false,
          synopsis: work.synopsis.trim(),
          synopsisEdited: true,
          coverImage: cover,
          publishedAt: today(),
          updatedAt: today(),
          episodes: added,
        };
        nextList = [updated, ...list];
      } else {
        const fresh = list.find((n) => n.id === novelId);
        if (!fresh) throw new Error("웹툰 작품을 찾지 못했어요.");
        const renumbered = [...fresh.episodes, ...added].map((e, i) => ({ ...e, no: i + 1 }));
        updated = { ...fresh, coverImage: cover, updatedAt: today(), episodes: renumbered };
        nextList = list.map((n) => (n.id === novelId ? updated : n));
      }

      if (!writeJSON(KEYS.published, nextList)) {
        throw new Error("QuotaExceededError: 브라우저 저장 공간이 모자라요.");
      }

      setTarget(novelId);
      setToast(`‘${updated.title}’에 ${added.length}화(컷 ${total}장)를 올렸어요.`);
      setFiles([]);
      setGroups([]);
      setEpTitle("");
      if (isNew) setWork({ title: "", genres: [], synopsis: "" });
      if (one.current) one.current.value = "";
      if (folder.current) folder.current.value = "";
    } catch (e) {
      // 실패 시 이번 업로드에서 저장된 IndexedDB 키를 모두 롤백한다
      if (isNew) {
        await deleteImages(`${novelId}/`).catch(() => {});
      } else {
        for (const prefix of writtenPrefixes) {
          await deleteImages(prefix).catch(() => {});
        }
      }
      setToast(String(e?.message || "").includes("Quota") ? "브라우저 저장 공간이 모자라요. 그림 수를 줄여 주세요." : e?.message || "웹툰을 올리지 못했어요.");
    } finally {
      setBusy(null);
    }
  };

  const removeEpisode = async (ep) => {
    if (!current) return;
    if (!window.confirm(`${ep.no}화 ‘${ep.title}’을 내릴까요?`)) return;
    await deleteImages(`${current.id}/${ep.id}/`).catch(() => {});
    const eps = current.episodes.filter((e) => e.id !== ep.id).map((e, i) => ({ ...e, no: i + 1 }));
    let nextCover = current.coverImage;
    if (!current.coverEdited && ep.no === 1) {
      const firstImg = eps[0]?.images?.[0];
      if (firstImg?.startsWith("idb:")) {
        try {
          const blob = await getImage(firstImg.slice(4));
          nextCover = blob ? await coverFromBlob(blob) : null;
        } catch {
          nextCover = null;
        }
      } else {
        nextCover = eps.length === 0 ? null : nextCover;
      }
    }
    const ok = writeJSON(
      KEYS.published,
      readJSON(KEYS.published, []).map((n) => (n.id === current.id ? { ...n, coverImage: nextCover, updatedAt: today(), episodes: eps } : n)),
    );
    if (ok) setToast(`${ep.no}화를 내렸어요.`);
  };

  const count = groups.length ? `${groups.length}화 · 컷 ${groups.reduce((s, g) => s + g.files.length, 0)}장` : files.length ? `컷 ${files.length}장` : "";

  return (
    <div className="space-y-5">
      <select value={target} onChange={(e) => setTarget(e.target.value)} className={field} aria-label="웹툰 대상 작품">
        {toons.map((n) => (
          <option key={n.id} value={n.id}>
            {n.title} — 지금 {n.episodes.length}화
          </option>
        ))}
        <option value={NEW}>＋ 새 웹툰 만들기</option>
      </select>

      {!current && (
        <div className="space-y-3 rounded-lg bg-muted/50 p-4">
          <input value={work.title} onChange={(e) => setWork({ ...work, title: e.target.value })} placeholder="웹툰 제목" className={field} />
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setWork({ ...work, genres: work.genres.includes(g) ? work.genres.filter((x) => x !== g) : [...work.genres, g] })}
                className={`rounded-full px-3 py-1 text-xs ${work.genres.includes(g) ? "bg-foreground text-background" : "border border-border bg-background"}`}
              >
                {g}
              </button>
            ))}
          </div>
          <textarea rows={3} value={work.synopsis} onChange={(e) => setWork({ ...work, synopsis: e.target.value })} placeholder="작품 소개" className={`${field} resize-y`} />
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm font-bold">한 회차 올리기</p>
          <input value={epTitle} onChange={(e) => setEpTitle(e.target.value)} placeholder="회차 제목" className={field} />
          <input ref={one} type="file" accept="image/*" multiple hidden onChange={(e) => pickOne(e.target.files)} />
          <button type="button" className={btnMuted} onClick={() => one.current?.click()}>
            컷 그림 고르기 (여러 장)
          </button>
          <p className="text-[11px] text-muted-foreground">파일 이름 순서(01, 02, …)대로 위에서 아래로 이어 붙여요.</p>
        </div>
        <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm font-bold">여러 회차 한꺼번에</p>
          <input ref={folder} type="file" multiple hidden webkitdirectory="" directory="" onChange={(e) => pickFolder(e.target.files)} />
          <button type="button" className={btnMuted} onClick={() => folder.current?.click()}>
            작품 폴더 고르기
          </button>
          <p className="text-[11px] text-muted-foreground">
            회차마다 하위 폴더(ep01, ep02 …)에 컷을 넣은 폴더를 고르세요. 웹툰 제작 도구(gen_webtoon.py)가 만든 폴더를 그대로 쓸 수 있어요.
          </p>
        </div>
      </div>

      {(files.length > 0 || groups.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3 text-sm">
          <span className="font-medium">{count} 준비됨</span>
          {groups.length > 0 && (
            <span className="text-xs text-muted-foreground">{groups.map((g, i) => titleFromFolder(g.name, i + 1)).slice(0, 6).join(", ")}{groups.length > 6 ? " …" : ""}</span>
          )}
          <select
            value={scheduleMode}
            onChange={(e) => setScheduleMode(e.target.value)}
            aria-label="웹툰 예약 연재"
            className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs"
          >
            {SCHEDULE_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <button type="button" className={`${btnPrimary} ml-auto`} disabled={!!busy} onClick={upload}>
            {busy ? `올리는 중 ${busy.done}/${busy.total}` : "연재하기"}
          </button>
        </div>
      )}

      {current && current.episodes.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-bold">올린 회차</p>
          <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {current.episodes.map((ep) => (
              <li key={ep.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 truncate">
                  {ep.no}화 {ep.title} <span className="text-xs text-muted-foreground">· 컷 {ep.images?.length || 0}장</span>
                  {isEpisodeScheduled(ep) && (
                    <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      예약 · {formatPublishAt(ep.publishAt)}
                    </span>
                  )}
                </span>
                <button type="button" className="text-xs text-muted-foreground hover:text-red-500" onClick={() => removeEpisode(ep)}>
                  내리기
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">
        컷 그림은 폭 720px로 줄여 이 브라우저에 저장돼요. 다른 기기로 옮길 땐 사이트 설정의 백업 파일(그림 포함)을 쓰세요. 올린 회차의 제목·컷 순서는 위 ‘연재 중인 작품 → 회차 관리’에서 고쳐요.
      </p>
    </div>
  );
}
