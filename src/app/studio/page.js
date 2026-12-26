"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Cover from "@/components/Cover";
import { BookIcon, ListIcon, PenIcon, RefreshIcon, TrashIcon, UploadIcon } from "@/components/Icons";
import { GENRES } from "@/lib/novels";
import { EVT_ERR, isTrackingAllowed, KEYS, novelHref, readJSON, usePrefs, usePublished, useUser, writeJSON } from "@/lib/store";
import { charCount, parseManuscript, publishableEpisodes, readWriterLibrary, STATUS_LABEL, toSiteNovel, WRITER_LIBRARY_KEY } from "@/lib/manuscript";
import { BASE_PATH } from "@/lib/base";
import { checkNovel, countManuscriptIssues, fixNovel } from "@/lib/spell";
import { NovelSpellPanel, SpellChecker } from "@/components/SpellPanel";
import AgentPanel from "@/components/AgentPanel";
import ToonUpload from "@/components/ToonUpload";
import WebtoonStudio from "@/components/WebtoonStudio";
import { blobToDataURL, dataURLToBlob, deleteImages, getImage, listImages, putImage } from "@/lib/imagestore";
import EpisodeManager from "@/components/EpisodeManager";
import AccountPanel from "@/components/AccountPanel";
import MdImportReport, { SAMPLE_MD } from "@/components/MdImport";
import { addToWriterLibrary, parseMarkdownNovel } from "@/lib/markdown";
import { listAccounts, setPenName, signOut } from "@/lib/account";
import { buildPublishBundle, PUBLISH_BUNDLE_FILENAME } from "@/lib/publish-bundle.mjs";
import { isEpisodeScheduled } from "@/lib/schedule.mjs";
import {
  WRITER_LOCK_KEY,
  WRITER_SYNC_CHANNEL,
  isWriterTabOpen,
  notifyWriterLibraryChanged,
} from "@/lib/writer-sync.mjs";

function Card({ title, desc, children, right }) {
  return (
    <section className="p-6 md:p-8 rounded-2xl bg-card border border-border shadow-sm">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold border-l-4 border-primary pl-4">{title}</h2>
          {desc && <p className="text-sm text-muted-foreground mt-2 pl-5">{desc}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

const btn = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90 shadow-md`;
const btnMuted = `${btn} bg-muted text-muted-foreground hover:text-foreground`;

function DraftRow({ mv, published, onPublish }) {
  const [completedOnly, setCompletedOnly] = useState(published?.completedOnly || false);
  const [autoSpell, setAutoSpell] = useState(published?.autoSpell ?? true);
  const eps = publishableEpisodes(mv, { completedOnly });
  const spellCount = countManuscriptIssues(mv);
  const statusCount = {};
  for (const e of mv.episodes || []) if (e.kind !== "Group") statusCount[e.status] = (statusCount[e.status] || 0) + 1;
  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-4 py-4">
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div className="relative w-12 h-[72px] rounded-md overflow-hidden shrink-0 shadow-sm">
          <Cover novel={{ hue: mv.cover_hue || 0, title: mv.title, author: "" }} showTitle={false} />
        </div>
        <div className="min-w-0">
          <p className="font-bold truncate">
            {mv.title}
            {mv._from === "file" && <span className="ml-2 text-[10px] font-bold text-primary bg-primary/10 rounded-full px-2 py-0.5">파일</span>}
            {mv._from === "md" && <span className="ml-2 text-[10px] font-bold text-primary bg-primary/10 rounded-full px-2 py-0.5">MD 변환</span>}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            회차 {(mv.episodes || []).filter((e) => e.kind !== "Group").length}개 · 연재 가능 {eps.length}개 · {charCount(mv).toLocaleString("en-US")}자
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {Object.entries(statusCount)
              .map(([k, v]) => `${STATUS_LABEL[k] || k} ${v}`)
              .join(" · ")}
          </p>
          <p className={`text-[11px] mt-0.5 ${spellCount ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}`}>
            {spellCount ? `맞춤법 확인 필요 ${spellCount}곳` : "맞춤법 이상 없음"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none" title="연재할 때 흔히 틀리는 표기와 띄어쓰기를 자동으로 고쳐요">
          <input type="checkbox" checked={autoSpell} onChange={(e) => setAutoSpell(e.target.checked)} className="accent-[var(--primary)]" />
          맞춤법 자동 교정
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
          <input type="checkbox" checked={completedOnly} onChange={(e) => setCompletedOnly(e.target.checked)} className="accent-[var(--primary)]" />
          집필 완료 회차만
        </label>
        <button type="button" className={btnPrimary} disabled={eps.length === 0} onClick={() => onPublish(mv, completedOnly, autoSpell)}>
          {published ? <RefreshIcon size={14} /> : <UploadIcon size={14} />}
          {published ? "업데이트" : "연재하기"}
        </button>
      </div>
    </li>
  );
}

// 고른 그림을 2:3 비율로 잘라 작게 줄인 JPEG 데이터로 만든다 (브라우저 저장소에 넣을 수 있게)
function fileToCover(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const W = 400, H = 600;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const r = Math.max(W / img.width, H / img.height);
      const w = img.width * r, h = img.height * r;
      c.getContext("2d").drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("그림 파일을 읽지 못했어요."));
    img.src = URL.createObjectURL(file);
  });
}

function PublishedRow({ n, onChange, onRemove, onExportPublish, setToast }) {
  const [open, setOpen] = useState(false);
  const [eps, setEps] = useState(false);
  const [spell, setSpell] = useState(false);
  const [titleDraft, setTitleDraft] = useState(n.title);
  const [titleError, setTitleError] = useState("");
  const spellCount = checkNovel(n).length;
  const scheduledCount = (n.episodes || []).filter((e) => isEpisodeScheduled(e)).length;

  useEffect(() => {
    setTitleDraft(n.title);
    setTitleError("");
  }, [n.title, open]);

  const handleTitleChange = (e) => {
    const val = e.target.value;
    setTitleDraft(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setTitleError("작품 제목은 비워 둘 수 없어요.");
      return;
    }
    setTitleError("");
    onChange({ ...n, title: trimmed });
  };

  const handleTitleBlur = () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(n.title);
      setTitleError("");
      setToast("작품 제목은 비워 둘 수 없어 원래 제목으로 되돌렸어요.");
      return;
    }
    if (trimmed !== titleDraft) setTitleDraft(trimmed);
  };

  const toggleGenre = (g) => onChange({ ...n, genres: n.genres.includes(g) ? n.genres.filter((x) => x !== g) : [...n.genres, g] });
  return (
    <li className="py-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="relative w-12 h-[72px] rounded-md overflow-hidden shrink-0 shadow-sm">
            <Cover novel={n} showTitle={false} />
          </div>
          <div className="min-w-0">
            <p className="font-bold truncate">{n.title}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {n.kind || "소설"} · {n.author} · {n.episodes.length}화
              {scheduledCount > 0 ? ` (예약 ${scheduledCount}화)` : ""}
              {n.completed ? " 완결" : ""}
              {n.views > 0 ? ` · 조회 ${n.views.toLocaleString("en-US")}` : ""} · {n.updatedAt} 갱신
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href={novelHref(n)} className={btnMuted}>
            <BookIcon size={14} /> 작품 보기
          </Link>
          <button type="button" className={btnMuted} onClick={() => setEps(!eps)} aria-expanded={eps}>
            <ListIcon size={14} /> {eps ? "회차 닫기" : "회차 관리"}
          </button>
          <button type="button" className={btnMuted} onClick={() => setOpen(!open)}>
            <PenIcon size={14} /> {open ? "닫기" : "정보 고치기"}
          </button>
          <button
            type="button"
            className={`${btnMuted} ${spellCount ? "text-red-500" : ""}`}
            onClick={() => setSpell(!spell)}
            aria-expanded={spell}
          >
            맞춤법{spellCount ? ` ${spellCount}` : " ✓"}
          </button>
          <button
            type="button"
            className={btnMuted}
            disabled={n.episodes.length === 0}
            onClick={() => onExportPublish(n)}
            data-testid="export-publish-single"
          >
            <UploadIcon size={14} /> 출판 번들
          </button>
          <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => onRemove(n)}>
            <TrashIcon size={14} /> 내리기
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4 p-5 rounded-xl bg-muted/50 border border-border space-y-4">
          <label className="block">
            <span className="block text-sm font-medium mb-1">작품 제목</span>
            <input
              value={titleDraft}
              onChange={handleTitleChange}
              onBlur={handleTitleBlur}
              placeholder="작품 제목을 입력하세요"
              aria-label="작품 제목"
              data-testid="edit-novel-title"
              className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none"
            />
            {titleError && (
              <span className="mt-1 block text-xs text-red-500" role="alert">
                {titleError}
              </span>
            )}
          </label>
          <div className="grid md:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-medium mb-1">필명</span>
              <input
                value={n.author}
                onChange={(e) => onChange({ ...n, author: e.target.value })}
                className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none"
              />
            </label>
            <div>
              <span className="block text-sm font-medium mb-1">분류</span>
              <div className="flex gap-2">
                {["소설", "웹툰"].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onChange({ ...n, kind: k })}
                    className={`px-4 py-2 rounded-full text-sm font-medium ${n.kind === k ? "bg-primary text-primary-foreground" : "bg-background border border-border"}`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <span className="block text-sm font-medium mb-1">장르</span>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGenre(g)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    n.genres.includes(g) ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-sm font-medium mb-1">표지 그림</span>
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-24 rounded-md overflow-hidden shrink-0 shadow-sm">
                <Cover novel={n} showTitle={false} />
              </div>
              <div className="space-y-2">
                <label className={`${btnMuted} cursor-pointer`}>
                  <UploadIcon size={14} /> 그림 고르기
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files[0];
                      if (f) onChange({ ...n, coverImage: await fileToCover(f), coverEdited: true });
                      e.target.value = "";
                    }}
                  />
                </label>
                {n.coverImage && (
                  <button type="button" className={`${btnMuted} ml-2`} onClick={() => onChange({ ...n, coverImage: null, coverEdited: false })}>
                    그라데이션으로 되돌리기
                  </button>
                )}
                <p className="text-[11px] text-muted-foreground">ComfyUI 등으로 만든 그림을 고르면 세로 2:3으로 맞춰 들어가요.</p>
              </div>
            </div>
          </div>
          <label className="block">
            <span className="block text-sm font-medium mb-1">줄거리</span>
            <textarea
              rows={4}
              value={n.synopsis}
              onChange={(e) => onChange({ ...n, synopsis: e.target.value, synopsisEdited: true })}
              className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none resize-y"
            />
          </label>
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={!!n.aiAssisted} onChange={(e) => onChange({ ...n, aiAssisted: e.target.checked })} />
              AI 협업 표시
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={!!n.adult} onChange={(e) => onChange({ ...n, adult: e.target.checked })} />
              19금
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={!!n.completed} onChange={(e) => onChange({ ...n, completed: e.target.checked })} />
              완결
            </label>
          </div>
        </div>
      )}
      {eps && <EpisodeManager novel={n} setToast={setToast} />}
      {spell && <NovelSpellPanel novel={n} onChange={onChange} />}
    </li>
  );
}

export default function StudioPage() {
  const router = useRouter();
  const [user, , userReady] = useUser();
  const [allPublished, setPublished] = usePublished();
  // 이 계정의 작품만 관리한다. 주인 표시가 없는 예전 작품은 따로 보여 가져올 수 있게 한다.
  const published = user ? allPublished.filter((n) => n.owner === user.email) : [];
  const orphans = user ? allPublished.filter((n) => !n.owner) : [];
  const [prefs, setPrefs] = usePrefs();
  const [library, setLibrary] = useState(null); // 집필실 서재(같은 주소의 브라우저 저장소)
  const [files, setFiles] = useState([]); // 파일로 가져온 소설
  const [mdAuto, setMdAuto] = useState(true); // MD 원고는 올리자마자 연재
  const [conversions, setConversions] = useState([]); // MD 변환 결과 { key, fileName, novel, meta, report, publishedId }
  const [toast, setToast] = useState("");
  const fileInput = useRef(null);
  const [withImages, setWithImages] = useState(true);
  const [newNovel, setNewNovel] = useState(null); // 사이트에서 바로 시작하는 새 웹소설 { title, genres, synopsis }
  const [incomingBoard, setIncomingBoard] = useState(null); // AI 에이전트 → 콘티 스튜디오 전달용
  const [writerTabOpen, setWriterTabOpen] = useState(false);
  const backupInput = useRef(null);

  const reload = useCallback(() => {
    setLibrary(readWriterLibrary() || []);
    setWriterTabOpen(isWriterTabOpen());
  }, []);
  useEffect(() => {
    reload();
    const onStorage = (e) => {
      if (e.key === "novel_like_library" || e.key === WRITER_LOCK_KEY) reload();
    };
    const onFocus = () => reload();
    let ch = null;
    if (typeof BroadcastChannel === "function") {
      try {
        ch = new BroadcastChannel(WRITER_SYNC_CHANNEL);
        ch.addEventListener("message", (event) => {
          if (event?.data?.type === "library-updated") reload();
        });
      } catch {}
    }
    const hbCheck = window.setInterval(() => setWriterTabOpen(isWriterTabOpen()), 5000);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(hbCheck);
      ch?.close?.();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  // 이 브라우저에 계정이 하나뿐이면 주인 없는 예전 작품은 그 계정 것으로 본다
  useEffect(() => {
    if (!user || !orphans.length || Object.keys(listAccounts()).length !== 1) return;
    setPublished(readJSON(KEYS.published, []).map((n) => (n.owner ? n : { ...n, owner: user.email })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email, orphans.length]);

  // 계정을 막 만들고 들어왔을 때 인사
  useEffect(() => {
    if (!user) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("welcome")) {
      setToast(`${user.name} 작가님, 환영해요! 집필실에서 쓰거나 ‘새 웹소설 시작’으로 첫 작품을 올려 보세요.`);
      window.history.replaceState(null, "", window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  const claim = (n) => {
    setPublished(readJSON(KEYS.published, []).map((x) => (x.id === n.id ? { ...x, owner: user.email } : x)));
    setToast(`‘${n.title}’을 내 작품으로 가져왔어요.`);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // 브라우저 저장소 용량 초과 등 기록 실패 시 사용자에게 토스트 안내
  useEffect(() => {
    const onStoreError = (e) => {
      const isQuota = e?.detail?.isQuota;
      setToast(
        isQuota
          ? "브라우저 저장 공간이 모자라 저장하지 못했어요. 불필요한 작품이나 큰 표지를 정리해 주세요."
          : "브라우저 저장소에 기록하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    };
    window.addEventListener(EVT_ERR, onStoreError);
    return () => window.removeEventListener(EVT_ERR, onStoreError);
  }, []);

  const publish = (mv, completedOnly, autoSpell = true, meta = mv._meta) => {
    const list = readJSON(KEYS.published, []);
    const prev = list.find((n) => n.draftId === mv.id && n.source === "writer" && n.owner === user.email);
    let site = { ...toSiteNovel(mv, { author: meta?.author || user?.name, previous: prev, completedOnly }), owner: user.email };
    // MD 머리말의 장르·19금·완결은 처음 연재할 때 넣는다 (그 뒤엔 스튜디오에서 고친 값을 지킨다)
    if (!prev && meta) site = { ...site, genres: meta.genres?.length ? meta.genres : site.genres, adult: !!meta.adult, completed: !!meta.completed };
    let fixed = 0;
    if (autoSpell) {
      const r = fixNovel(site);
      site = r.novel;
      fixed = r.count;
    }
    site = { ...site, autoSpell };
    const next = prev ? list.map((n) => (n.id === prev.id ? site : n)) : [site, ...list];
    setPublished(next);
    const spellNote = fixed ? ` 맞춤법 ${fixed}곳을 고쳤어요.` : "";
    setToast((prev ? `‘${site.title}’ 연재를 업데이트했어요 (${site.episodes.length}화).` : `‘${site.title}’ 연재를 시작했어요! (${site.episodes.length}화)`) + spellNote);
    setConversions((all) => all.map((c) => (c.novel.id === mv.id ? { ...c, publishedId: site.id, updated: !!prev } : c)));
    return site;
  };

  // MD 원고 → 집필실 JSON, 필요하면 바로 연재
  const convertMd = async (f) => {
    const { novel, meta, report } = parseMarkdownNovel(await f.text(), f.name);
    const mv = { ...novel, _from: "md", _meta: meta };
    let publishedId = null;
    let updated = false;
    if (mdAuto) {
      const had = readJSON(KEYS.published, []).some((n) => n.draftId === novel.id && n.owner === user.email);
      publishedId = publish(mv, false, true, meta).id;
      updated = had;
    }
    setConversions((all) => [{ key: `${novel.id}-${Date.now()}`, fileName: f.name, novel, meta, report, publishedId, updated }, ...all.filter((c) => c.novel.id !== novel.id)]);
    return mv;
  };
  const sendToWriter = (c) => {
    try {
      const r = addToWriterLibrary(c.novel);
      setFiles((old) => old.filter((o) => o.id !== c.novel.id));
      reload();
      setConversions((all) => all.map((x) => (x.key === c.key ? { ...x, inWriter: true } : x)));
      setToast(r.replaced ? `집필실의 ‘${c.novel.title}’을 새 원고로 바꿨어요. 열려 있는 집필실 탭은 닫고 다시 열어 주세요.` : `‘${c.novel.title}’을 집필실 서재에 넣었어요. 열려 있는 집필실 탭은 닫고 다시 열어 주세요.`);
    } catch (e) {
      setToast(e.message);
    }
  };

  const onFiles = async (fileList) => {
    const found = [];
    let md = 0;
    for (const f of fileList) {
      try {
        if (/\.(md|markdown|txt)$/i.test(f.name)) {
          found.push(await convertMd(f));
          md++;
          continue;
        }
        const novels = parseManuscript(await f.text());
        novels.forEach((n) => found.push({ ...n, _from: "file" }));
      } catch (e) {
        setToast(`${f.name}: ${e.message}`);
        return;
      }
    }
    if (found.length) {
      setFiles((old) => [...found, ...old.filter((o) => !found.some((n) => n.id === o.id && n.title === o.title))]);
      if (md && mdAuto) setToast(`MD 원고 ${md}편을 서식에 맞춰 바꾸고 바로 연재했어요. 아래 변환 결과를 확인해 주세요.`);
      else setToast(`소설 ${found.length}편을 읽었어요. 아래에서 연재하기를 눌러 주세요.`);
    }
  };
  const downloadSample = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([SAMPLE_MD], { type: "text/markdown" }));
    a.download = "원고-예시.md";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const createNovel = () => {
    if (!newNovel.title.trim()) return setToast("작품 제목을 넣어 주세요.");
    const d = new Date();
    const day = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
    const novel = {
      id: `sn-${Date.now().toString(36)}`,
      source: "writer",
      draftId: null,
      title: newNovel.title.trim(),
      author: user?.name || "익명 작가",
      owner: user.email,
      kind: "소설",
      genres: newNovel.genres,
      views: 0,
      hue: Math.floor(Math.random() * 8),
      adult: false,
      aiAssisted: false,
      synopsis: newNovel.synopsis.trim(),
      synopsisEdited: true,
      publishedAt: day,
      updatedAt: day,
      episodes: [],
    };
    setPublished([novel, ...readJSON(KEYS.published, [])]);
    setNewNovel(null);
    setToast(`‘${novel.title}’을 만들었어요. 회차 관리에서 1화를 써 보세요.`);
  };

  const update = (n) => setPublished(readJSON(KEYS.published, []).map((x) => (x.id === n.id ? n : x)));
  const remove = (n) => {
    if (!window.confirm(`‘${n.title}’ 연재를 내릴까요? 집필실에 있는 원고는 그대로예요.`)) return;
    setPublished(readJSON(KEYS.published, []).filter((x) => x.id !== n.id));
    deleteImages(`${n.id}/`).catch(() => {});
  };

  const exportBackup = async () => {
    const novels = readJSON(KEYS.published, []).filter((n) => n.owner === user.email);
    let images = {};
    if (withImages) {
      // 연재 중인 웹툰 컷만 담는다 (내린 작품의 남은 그림은 빼고)
      const used = new Set(novels.flatMap((n) => n.episodes.flatMap((e) => (e.images || []).filter((s) => s.startsWith("idb:")).map((s) => s.slice(4)))));
      try {
        for (const [key, blob] of await listImages()) if (used.has(key)) images[key] = await blobToDataURL(blob);
      } catch {
        images = {};
      }
    }
    const writerLibrary = readJSON(WRITER_LIBRARY_KEY, null);
    const favorites = readJSON(KEYS.favorites, []);
    const lastRead = readJSON(KEYS.lastRead, {});
    const payload = {
      app: "NovelsToons",
      version: 2,
      novels,
      images,
      writerLibrary,
      favorites,
      lastRead,
    };
    const blob = new Blob([JSON.stringify(payload, null, 1)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "novels-toons-연재-백업.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importBackup = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== "NovelsToons" || !Array.isArray(data.novels)) throw new Error("INVALID_BACKUP");
      const list = readJSON(KEYS.published, []);
      let restoredImages = 0;
      for (const [key, url] of Object.entries(data.images || {})) {
        await putImage(key, await dataURLToBlob(url));
        restoredImages++;
      }
      // 백업을 되살린 계정의 작품이 된다 (다른 계정의 같은 작품은 건드리지 않는다)
      const othersIds = new Set(list.filter((n) => n.owner && n.owner !== user.email).map((n) => n.id));
      const incoming = data.novels.filter((n) => !othersIds.has(n.id)).map((n) => ({ ...n, owner: user.email }));
      const skipped = data.novels.length - incoming.length;
      const merged = [...incoming, ...list.filter((n) => !incoming.some((m) => m.id === n.id))];
      if (!setPublished(merged)) return;

      // v2 확장 필드 병합 복원 (v1 백업에는 없으므로 생략되어 100% 하위 호환 유지)
      let restoredDrafts = 0;
      if (data.writerLibrary && typeof data.writerLibrary === "object" && Array.isArray(data.writerLibrary.novels)) {
        const curLib = readJSON(WRITER_LIBRARY_KEY, null);
        if (curLib && Array.isArray(curLib.novels)) {
          const incomingById = new Map(data.writerLibrary.novels.map((n) => [n.id, n]));
          const mergedDrafts = [
            ...data.writerLibrary.novels,
            ...curLib.novels.filter((n) => !incomingById.has(n.id)),
          ];
          const nextId = Math.max(Number(curLib.next_id) || 1000, Number(data.writerLibrary.next_id) || 1000);
          const mergedPhrases = [...new Set([...(curLib.phrases || []), ...(data.writerLibrary.phrases || [])])];
          writeJSON(WRITER_LIBRARY_KEY, {
            ...curLib,
            novels: mergedDrafts,
            next_id: nextId,
            local_memo: curLib.local_memo || data.writerLibrary.local_memo || "",
            phrases: mergedPhrases,
          });
        } else {
          writeJSON(WRITER_LIBRARY_KEY, data.writerLibrary);
        }
        notifyWriterLibraryChanged({ source: "studio", reason: "backup-restore" });
        restoredDrafts = data.writerLibrary.novels.length;
        reload();
      }

      let restoredFavs = 0;
      if (Array.isArray(data.favorites) && data.favorites.length > 0) {
        const curFavs = readJSON(KEYS.favorites, []);
        const nextFavs = [...new Set([...curFavs, ...data.favorites.filter((x) => typeof x === "string")])];
        restoredFavs = nextFavs.length - curFavs.length;
        writeJSON(KEYS.favorites, nextFavs);
      }

      let restoredLastRead = 0;
      if (data.lastRead && typeof data.lastRead === "object" && !Array.isArray(data.lastRead) && isTrackingAllowed()) {
        const curLast = readJSON(KEYS.lastRead, {});
        const entries = Object.entries(data.lastRead).filter(([k, v]) => typeof k === "string" && typeof v === "string");
        if (entries.length > 0) {
          const nextLast = { ...curLast };
          for (const [k, v] of entries) {
            if (nextLast[k] !== v) restoredLastRead++;
            nextLast[k] = v;
          }
          writeJSON(KEYS.lastRead, nextLast);
        }
      }

      const extras = [
        skipped > 0 ? `다른 계정 작품 ${skipped}편 제외` : "",
        restoredImages > 0 ? `웹툰 컷 ${restoredImages}장` : "",
        restoredDrafts > 0 ? `집필실 원고 ${restoredDrafts}편` : "",
        restoredFavs > 0 ? `즐겨찾기 ${restoredFavs}건` : "",
        restoredLastRead > 0 ? `이어 읽기 ${restoredLastRead}건` : "",
      ].filter(Boolean);
      setToast(`연재 작품 ${incoming.length}편을 되살렸어요.${extras.length ? ` (${extras.join(" · ")})` : ""}`);
    } catch (e) {
      setToast(String(e?.message || "").includes("Quota") ? "브라우저 저장 공간이 모자라요." : "Novels&Toons 백업 파일이 아니에요.");
    }
  };

  const resolveImageDataUrl = async (src) => {
    if (!src) return null;
    if (src.startsWith("data:image/")) return src;
    if (src.startsWith("idb:")) {
      const blob = await getImage(src.slice(4));
      return blob ? blobToDataURL(blob) : null;
    }
    return null;
  };

  const exportPublishBundle = async (targets) => {
    const list = (Array.isArray(targets) ? targets : [targets]).filter((n) => n && (n.episodes?.length || 0) > 0);
    if (list.length === 0) {
      return setToast("공개 출판 번들로 내보낼 회차가 있는 작품이 없어요.");
    }
    try {
      const bundle = await buildPublishBundle(list, { resolveImageDataUrl });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = PUBLISH_BUNDLE_FILENAME;
      a.click();
      URL.revokeObjectURL(a.href);
      const label = list.length === 1 ? `‘${list[0].title}’` : `작품 ${list.length}편`;
      setToast(`${label} 공개 출판 번들을 내려받았어요. 저장소에서 npm run publish:import 로 반영하세요.`);
    } catch (e) {
      setToast(e?.message || "공개 출판 번들을 만들지 못했어요.");
    }
  };

  if (!userReady) return <main className="min-h-screen" />;

  if (!user) {
    return (
      <main className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md p-8 rounded-2xl bg-card border border-border shadow-xl text-center space-y-4">
          <div className="inline-flex p-3 text-primary">
            <PenIcon size={28} />
          </div>
          <h1 className="text-2xl font-bold">작가 스튜디오</h1>
          <p className="text-sm text-muted-foreground">집필실에서 쓴 소설을 연재하려면 먼저 로그인해 주세요.</p>
          <Link href="/login/?next=/studio/" className="block w-full py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:opacity-90 transition">
            로그인하러 가기
          </Link>
          <Link href="/login/?mode=signup&next=/studio/" className="block text-sm text-muted-foreground underline hover:text-foreground">
            처음이에요 · 계정 만들기
          </Link>
        </div>
      </main>
    );
  }

  const draftList = [...(library || []), ...files];
  const pubByDraft = (mv) => published.find((n) => n.source === "writer" && n.draftId === mv.id);

  return (
    <main className="min-h-screen bg-background text-foreground pb-20">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm text-primary font-medium mb-1">작가 스튜디오</p>
            <h1 className="text-3xl md:text-4xl font-bold font-serif">{user.name} 작가님의 서재</h1>
            <p className="text-muted-foreground mt-2">집필실에서 쓰고, 여기서 한 번에 연재해요.</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">필명</span>
              <input
                value={user.name}
                maxLength={20}
                aria-label="필명"
                onChange={(e) => setPenName(user.email, e.target.value)}
                onBlur={(e) => !e.target.value.trim() && setPenName(user.email, user.email.split("@")[0])}
                className="w-32 px-3 py-1.5 rounded-full bg-muted border border-border outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
            <button
              type="button"
              className={btnMuted}
              onClick={() => {
                signOut();
                router.push("/");
              }}
            >
              로그아웃
            </button>
          </div>
        </div>

        <Card
          title="집필실"
          desc="이 사이트의 집필실에서 저장한 소설이 자동으로 보여요. 다 쓴 뒤 연재하기를 누르면 바로 올라가요."
          right={
            <div className="flex gap-2 shrink-0">
              <a href={`${BASE_PATH}/writer/`} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
                <PenIcon size={14} /> 집필실 열기
              </a>
              <button type="button" className={btnMuted} onClick={reload}>
                <RefreshIcon size={14} /> 다시 읽기
              </button>
            </div>
          }
        >
          {writerTabOpen && (
            <div
              className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200"
              data-testid="writer-open-notice"
              role="status"
            >
              집필실 탭이 열려 있어요. 스튜디오에서 MD 원고를 보내거나 백업을 복원하면 열려 있는 집필실 탭의 자동 덮어쓰기를 막고 새로고침 안내를 띄워 드려요.
            </div>
          )}
          {draftList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground space-y-2">
              <p>아직 집필실에 저장된 소설이 없어요.</p>
              <p>
                ‘집필실 열기’로 집필실에서 글을 쓰거나, 데스크톱 집필실의 <b className="text-foreground">프로젝트 내보내기</b>로 만든 파일을 아래에서 가져오세요.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {draftList.map((mv, i) => (
                <DraftRow key={`${mv._from || "lib"}-${mv.id}-${i}`} mv={mv} published={pubByDraft(mv)} onPublish={publish} />
              ))}
            </ul>
          )}
          <div
            className="mt-5 rounded-xl border border-dashed border-border p-5 flex flex-col sm:flex-row items-center justify-between gap-3 hover:border-primary/60 transition-colors"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onFiles(e.dataTransfer.files);
            }}
          >
            <div className="text-sm text-muted-foreground text-center sm:text-left space-y-1.5">
              <p>
                데스크톱 집필실에서 내보낸 소설 파일(.json)이나 <b className="text-foreground">Markdown 원고(.md·.txt)</b>를 여기에 끌어 놓거나 골라 주세요.
              </p>
              <p className="text-xs">MD 원고는 회차를 나누고 서식을 맞춰 집필실 JSON으로 바꿔요.</p>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
                <input type="checkbox" checked={mdAuto} onChange={(e) => setMdAuto(e.target.checked)} className="accent-[var(--primary)]" data-testid="md-auto" />
                MD 원고는 올리자마자 바로 연재 (끄면 아래 목록에서 확인한 뒤 연재)
              </label>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json,.md,.markdown,.txt,text/markdown,text/plain"
              multiple
              hidden
              onChange={(e) => {
                onFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <button type="button" className={btnMuted} onClick={() => fileInput.current?.click()}>
                <UploadIcon size={14} /> 파일 고르기
              </button>
              <button type="button" className="text-xs text-muted-foreground underline hover:text-foreground" onClick={downloadSample}>
                MD 원고 예시 받기
              </button>
            </div>
          </div>
          {conversions.length > 0 && (
            <MdImportReport
              items={conversions}
              published={published}
              onPublish={(c) => publish({ ...c.novel, _from: "md", _meta: c.meta }, false, true, c.meta)}
              onSendToWriter={sendToWriter}
              onClose={(c) => setConversions((all) => all.filter((x) => x.key !== c.key))}
            />
          )}
        </Card>

        <Card
          title="연재 중인 작품"
          desc="필명·장르·줄거리를 고치면 첫 화면과 작품 페이지에 바로 반영돼요. ‘회차 관리’에서 회차 순서를 바꾸고, 고치고, 내릴 수 있어요."
          right={
            <div className="flex flex-wrap gap-2 shrink-0">
              {published.some((n) => n.episodes.length > 0) && (
                <button
                  type="button"
                  className={btnMuted}
                  onClick={() => exportPublishBundle(published)}
                  data-testid="export-publish-all"
                >
                  <UploadIcon size={14} /> 공개 출판 번들 내보내기
                </button>
              )}
              {!newNovel && (
                <button type="button" className={`${btnPrimary} shrink-0`} onClick={() => setNewNovel({ title: "", genres: [], synopsis: "" })}>
                  <PenIcon size={14} /> 새 웹소설 시작
                </button>
              )}
            </div>
          }
        >
          {newNovel && (
            <div className="mb-5 space-y-3 rounded-xl border border-primary/40 bg-muted/50 p-4" data-testid="new-novel">
              <p className="text-sm font-bold">새 웹소설 시작하기</p>
              <input
                value={newNovel.title}
                onChange={(e) => setNewNovel({ ...newNovel, title: e.target.value })}
                placeholder="작품 제목"
                className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      setNewNovel({ ...newNovel, genres: newNovel.genres.includes(g) ? newNovel.genres.filter((x) => x !== g) : [...newNovel.genres, g] })
                    }
                    className={`rounded-full px-3 py-1 text-xs ${newNovel.genres.includes(g) ? "bg-foreground text-background" : "border border-border bg-background"}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={newNovel.synopsis}
                onChange={(e) => setNewNovel({ ...newNovel, synopsis: e.target.value })}
                placeholder="작품 소개"
                className="w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none resize-y"
              />
              <div className="flex justify-end gap-2">
                <button type="button" className={btnMuted} onClick={() => setNewNovel(null)}>
                  취소
                </button>
                <button type="button" className={btnPrimary} onClick={createNovel}>
                  작품 만들기
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">만든 뒤 아래 목록의 ‘회차 관리 → 새 회차 쓰기’로 바로 연재해요. 긴 글은 집필실에서 쓰는 편이 편해요.</p>
            </div>
          )}
          {orphans.length > 0 && (
            <div className="mb-5 rounded-xl border border-dashed border-amber-400/60 p-4" data-testid="orphans">
              <p className="text-sm font-bold">주인 표시가 없는 작품 {orphans.length}편</p>
              <p className="mt-1 text-xs text-muted-foreground">계정별로 작품을 나누기 전에 올렸거나, 지운 계정이 남긴 작품이에요. 내 작품이면 가져오세요.</p>
              <ul className="mt-3 space-y-2">
                {orphans.map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      {n.title} <span className="text-xs text-muted-foreground">· {n.author} · {n.episodes.length}화</span>
                    </span>
                    <button type="button" className={btnMuted} onClick={() => claim(n)}>
                      내 작품으로 가져오기
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {published.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">아직 연재 중인 작품이 없어요. 위에서 집필실 소설을 연재해 보세요.</p>
          ) : (
            <ul className="divide-y divide-border">
              {published.map((n) => (
                <PublishedRow key={n.id} n={n} onChange={update} onRemove={remove} onExportPublish={exportPublishBundle} setToast={setToast} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="웹툰 올리기" desc="컷 그림을 골라 회차로 연재해요. 작품 폴더를 고르면 여러 회차를 한 번에 올릴 수 있어요.">
          <ToonUpload user={user} published={published} setToast={setToast} />
        </Card>

        <Card
          title="웹툰 콘티 스튜디오"
          desc="위키백과 소재 조사, 파이프(|) 대본·JSON 편집, 브라우저 Canvas 말풍선 합성으로 다운로드 없이 바로 연재하거나 예약 연재해요."
        >
          <WebtoonStudio
            user={user}
            published={published}
            incomingBoard={incomingBoard}
            onClearIncoming={() => setIncomingBoard(null)}
            setToast={setToast}
          />
        </Card>

        <Card
          title="AI 집필 에이전트"
          desc="작품 소개·지난 회차·집필실 위키를 읽고 실시간 스트리밍으로 다음 회차를 기획·집필·퇴고까지 써 줘요. Claude·Gemini·OpenAI 호환을 모두 지원해요."
        >
          <AgentPanel user={user} published={published} onStoryboardReady={setIncomingBoard} setToast={setToast} />
        </Card>

        <Card title="맞춤법 검사기" desc="회차 원고나 작가의 말을 붙여 넣으면 자주 틀리는 표기와 띄어쓰기를 찾아 고쳐 줘요.">
          <SpellChecker />
        </Card>

        <Card title="계정" desc="비밀번호를 바꾸거나 계정을 지울 수 있어요. 계정은 이 브라우저에만 있어서, 비밀번호를 잊으면 되찾을 수 없어요.">
          <AccountPanel user={user} myWorks={published.length} setToast={setToast} onDeleted={() => router.push("/")} />
        </Card>

        <Card title="사이트 설정" desc="연재 작품은 이 브라우저에 저장돼요. 다른 기기로 옮길 땐 백업 파일을 쓰세요.">
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-medium">공식 연재작 함께 표시</span>
                <span className="block text-sm text-muted-foreground">끄면 첫 화면에 내 스튜디오 작품만 보여요.</span>
              </span>
              <input type="checkbox" checked={prefs.showSamples} onChange={(e) => setPrefs({ ...prefs, showSamples: e.target.checked })} className="w-5 h-5" />
            </label>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-medium">백업에 웹툰 그림 넣기</span>
                <span className="block text-sm text-muted-foreground">켜 두면 올린 컷 그림까지 백업 파일 하나에 담겨 다른 기기에서 그대로 되살아나요. 파일이 커질 수 있어요.</span>
              </span>
              <input type="checkbox" checked={withImages} onChange={(e) => setWithImages(e.target.checked)} className="w-5 h-5" />
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" className={btnMuted} onClick={exportBackup}>
                백업 파일 만들기
              </button>
              <input
                ref={backupInput}
                type="file"
                accept=".json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  try {
                    if (f) await importBackup(f);
                  } finally {
                    e.target.value = "";
                  }
                }}
              />
              <button type="button" className={btnMuted} onClick={() => backupInput.current?.click()}>
                백업에서 되살리기
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              백업 파일(v2)에는 내 연재 작품·웹툰 그림뿐 아니라 집필실 서재(위키 포함)·즐겨찾기·이어 읽기 기록이 함께 담겨요. 예전 v1 백업 파일도 그대로 되살릴 수 있어요.
            </p>
          </div>
        </Card>
      </div>
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] px-5 py-3 rounded-full bg-foreground text-background text-sm font-medium shadow-2xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </main>
  );
}
