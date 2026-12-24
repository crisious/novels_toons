"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Cover from "@/components/Cover";
import { BookIcon, PenIcon, RefreshIcon, TrashIcon, UploadIcon } from "@/components/Icons";
import { GENRES } from "@/lib/novels";
import { KEYS, novelHref, readJSON, usePrefs, usePublished, useUser, writeJSON } from "@/lib/store";
import { charCount, parseManuscript, publishableEpisodes, readWriterLibrary, STATUS_LABEL, toSiteNovel } from "@/lib/manuscript";
import { BASE_PATH } from "@/lib/base";
import { checkNovel, countManuscriptIssues, fixNovel } from "@/lib/spell";
import { NovelSpellPanel, SpellChecker } from "@/components/SpellPanel";
import AgentPanel from "@/components/AgentPanel";
import ToonUpload from "@/components/ToonUpload";
import { deleteImages } from "@/lib/imagestore";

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

function PublishedRow({ n, onChange, onRemove }) {
  const [open, setOpen] = useState(false);
  const [spell, setSpell] = useState(false);
  const spellCount = checkNovel(n).length;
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
              {n.author} · {n.episodes.length}화 · 조회 {(n.views || 0).toLocaleString("en-US")} · {n.updatedAt} 갱신
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href={novelHref(n)} className={btnMuted}>
            <BookIcon size={14} /> 작품 보기
          </Link>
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
          <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => onRemove(n)}>
            <TrashIcon size={14} /> 내리기
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4 p-5 rounded-xl bg-muted/50 border border-border space-y-4">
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
                      if (f) onChange({ ...n, coverImage: await fileToCover(f) });
                      e.target.value = "";
                    }}
                  />
                </label>
                {n.coverImage && (
                  <button type="button" className={`${btnMuted} ml-2`} onClick={() => onChange({ ...n, coverImage: null })}>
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
          </div>
        </div>
      )}
      {spell && <NovelSpellPanel novel={n} onChange={onChange} />}
    </li>
  );
}

export default function StudioPage() {
  const router = useRouter();
  const [user, setUser, userReady] = useUser();
  const [published, setPublished] = usePublished();
  const [prefs, setPrefs] = usePrefs();
  const [library, setLibrary] = useState(null); // 집필실 서재(같은 주소의 브라우저 저장소)
  const [files, setFiles] = useState([]); // 파일로 가져온 소설
  const [toast, setToast] = useState("");
  const fileInput = useRef(null);
  const backupInput = useRef(null);

  const reload = useCallback(() => setLibrary(readWriterLibrary() || []), []);
  useEffect(() => {
    reload();
    const onStorage = (e) => e.key === "novel_like_library" && reload();
    const onFocus = () => reload();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const publish = (mv, completedOnly, autoSpell = true) => {
    const list = readJSON(KEYS.published, []);
    const prev = list.find((n) => n.draftId === mv.id && n.source === "writer");
    let site = toSiteNovel(mv, { author: user?.name, previous: prev, completedOnly });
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
  };

  const onFiles = async (fileList) => {
    const found = [];
    for (const f of fileList) {
      try {
        const novels = parseManuscript(await f.text());
        novels.forEach((n) => found.push({ ...n, _from: "file" }));
      } catch (e) {
        setToast(`${f.name}: ${e.message}`);
      }
    }
    if (found.length) {
      setFiles((old) => [...found, ...old.filter((o) => !found.some((n) => n.id === o.id && n.title === o.title))]);
      setToast(`소설 ${found.length}편을 읽었어요. 아래에서 연재하기를 눌러 주세요.`);
    }
  };

  const update = (n) => setPublished(readJSON(KEYS.published, []).map((x) => (x.id === n.id ? n : x)));
  const remove = (n) => {
    if (!window.confirm(`‘${n.title}’ 연재를 내릴까요? 집필실에 있는 원고는 그대로예요.`)) return;
    setPublished(readJSON(KEYS.published, []).filter((x) => x.id !== n.id));
    deleteImages(`${n.id}/`).catch(() => {});
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ app: "NovelsToons", version: 1, novels: readJSON(KEYS.published, []) }, null, 2)], {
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
      if (data.app !== "NovelsToons" || !Array.isArray(data.novels)) throw new Error();
      const list = readJSON(KEYS.published, []);
      const merged = [...data.novels, ...list.filter((n) => !data.novels.some((m) => m.id === n.id))];
      setPublished(merged);
      setToast(`연재 작품 ${data.novels.length}편을 되살렸어요.`);
    } catch {
      setToast("Novels&Toons 백업 파일이 아니에요.");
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
          <Link href="/login/" className="block w-full py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:opacity-90 transition">
            로그인하러 가기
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
                onChange={(e) => {
                  const name = e.target.value;
                  setUser({ ...user, name });
                  const acc = readJSON(KEYS.accounts, {});
                  if (acc[user.email]) {
                    acc[user.email].penName = name;
                    writeJSON(KEYS.accounts, acc);
                  }
                }}
                className="w-32 px-3 py-1.5 rounded-full bg-muted border border-border outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
            <button
              type="button"
              className={btnMuted}
              onClick={() => {
                writeJSON(KEYS.user, null);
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
              <a href={`${BASE_PATH}/writer/`} target="_blank" rel="noopener" className={btnPrimary}>
                <PenIcon size={14} /> 집필실 열기
              </a>
              <button type="button" className={btnMuted} onClick={reload}>
                <RefreshIcon size={14} /> 다시 읽기
              </button>
            </div>
          }
        >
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
            <p className="text-sm text-muted-foreground text-center sm:text-left">
              데스크톱 집필실에서 내보낸 소설 파일(.json)을 여기에 끌어 놓거나 골라 주세요.
            </p>
            <input ref={fileInput} type="file" accept=".json,application/json" multiple hidden onChange={(e) => onFiles(e.target.files)} />
            <button type="button" className={btnMuted} onClick={() => fileInput.current?.click()}>
              <UploadIcon size={14} /> 파일 고르기
            </button>
          </div>
        </Card>

        <Card title="연재 중인 작품" desc="필명·장르·줄거리를 고치면 첫 화면과 작품 페이지에 바로 반영돼요.">
          {published.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">아직 연재 중인 작품이 없어요. 위에서 집필실 소설을 연재해 보세요.</p>
          ) : (
            <ul className="divide-y divide-border">
              {published.map((n) => (
                <PublishedRow key={n.id} n={n} onChange={update} onRemove={remove} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="웹툰 올리기" desc="컷 그림을 골라 회차로 연재해요. 작품 폴더를 고르면 여러 회차를 한 번에 올릴 수 있어요.">
          <ToonUpload user={user} published={published} setToast={setToast} />
        </Card>

        <Card
          title="AI 집필 에이전트"
          desc="작품 소개와 지난 회차를 읽고 다음 회차를 기획·집필·퇴고까지 알아서 써 줘요. 새 작품을 처음부터 시작할 수도 있어요."
        >
          <AgentPanel user={user} published={published} setToast={setToast} />
        </Card>

        <Card title="맞춤법 검사기" desc="회차 원고나 작가의 말을 붙여 넣으면 자주 틀리는 표기와 띄어쓰기를 찾아 고쳐 줘요.">
          <SpellChecker />
        </Card>

        <Card title="사이트 설정" desc="연재 작품은 이 브라우저에 저장돼요. 다른 기기로 옮길 땐 백업 파일을 쓰세요.">
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-medium">예시 작품 보이기</span>
                <span className="block text-sm text-muted-foreground">끄면 첫 화면에 내가 연재한 작품만 보여요.</span>
              </span>
              <input type="checkbox" checked={prefs.showSamples} onChange={(e) => setPrefs({ ...prefs, showSamples: e.target.checked })} className="w-5 h-5" />
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" className={btnMuted} onClick={exportBackup}>
                백업 파일 만들기
              </button>
              <input ref={backupInput} type="file" accept=".json" hidden onChange={(e) => e.target.files[0] && importBackup(e.target.files[0])} />
              <button type="button" className={btnMuted} onClick={() => backupInput.current?.click()}>
                백업에서 되살리기
              </button>
            </div>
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
