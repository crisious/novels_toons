"use client";
// 웹툰 콘티 스튜디오: 위키백과 소재 조사 · 다회차(최대 10화, 2~12컷) 콘티 표 편집 ·
// 파이프(|) 대본 & JSON 불러오기/내보내기 · 브라우저 Canvas 말풍선 합성(720×960 JPEG) & 원클릭 예약/즉시 연재
import { useEffect, useMemo, useRef, useState } from "react";
import { GENRES } from "@/lib/novels";
import { KEYS, readJSON, writeJSON } from "@/lib/store";
import { coverFromBlob, deleteImages, putImage } from "@/lib/imagestore";
import { readAgentSettings } from "@/lib/agent-storage.mjs";
import { DEFAULT_SETTINGS, writeStoryboard } from "@/lib/agent";
import {
  MAX_EPISODES,
  MAX_PANELS,
  MIN_PANELS,
  createDefaultStoryboard,
  createEmptyPanel,
  exportStoryboardJson,
  normalizeStoryboard,
  panelAltText,
  parsePipeScript,
  probeLocalComfyUI,
  renderPanelToBlob,
  renderPanelToDataUrl,
} from "@/lib/webtoon-canvas.mjs";
import {
  mergeResearchNotes,
  researchNotesToText,
  searchKoreanWiki,
} from "@/lib/wiki-research.mjs";
import { SCHEDULE_MODES, computeScheduledPublishTimes, formatPublishAt } from "@/lib/schedule.mjs";

const btn = "inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-muted text-muted-foreground hover:text-foreground`;
const field = "w-full p-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary outline-none";
const NEW = "__new__";

function today() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("이미지 파일을 읽지 못했어요."));
    r.readAsDataURL(file);
  });
}

export default function WebtoonStudio({ user, published, incomingBoard, onClearIncoming, setToast }) {
  const toons = useMemo(() => published.filter((n) => n.kind === "웹툰"), [published]);
  const [target, setTarget] = useState(NEW);
  const [board, setBoard] = useState(() =>
    createDefaultStoryboard({
      title: "",
      author: user?.name || "",
      genres: [],
      synopsis: "",
      episodesCount: 2,
      panelsPerEpisode: 3,
    }),
  );
  const [activeEp, setActiveEp] = useState(0);
  const [scheduleMode, setScheduleMode] = useState("immediate");
  const [publishScope, setPublishScope] = useState("all"); // "all" | "current"
  const [busy, setBusy] = useState(null);

  // 위키백과 소재 조사 상태
  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiQuery, setWikiQuery] = useState("");
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiError, setWikiError] = useState("");
  const [wikiResults, setWikiResults] = useState([]);
  const [wikiSelected, setWikiSelected] = useState({});
  const [researchNotes, setResearchNotes] = useState([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualBody, setManualBody] = useState("");

  // 파이프(|) 대본 입력 상태
  const [pipeOpen, setPipeOpen] = useState(false);
  const [pipeText, setPipeText] = useState("");

  // 선택적 로컬 ComfyUI 연동 상태
  const [comfyUrl, setComfyUrl] = useState("http://127.0.0.1:8188");
  const [comfyStatus, setComfyStatus] = useState(null);

  // Canvas 미리보기
  const [previewUrls, setPreviewUrls] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  const jsonInputRef = useRef(null);

  // AI 집필 에이전트에서 넘겨준 콘티가 있으면 편집기로 바로 로드
  useEffect(() => {
    if (!incomingBoard) return;
    try {
      const norm = normalizeStoryboard(incomingBoard, { enforceMinPanels: true });
      setBoard(norm);
      setActiveEp(0);
      setPreviewOpen(false);
      setPreviewUrls([]);
      setToast(`AI 콘티 ‘${norm.title || "새 웹툰"}’(${norm.episodes.length}화)을 콘티 편집기로 불러왔어요.`);
    } catch (e) {
      setToast(e?.message || "콘티를 불러오지 못했어요.");
    } finally {
      onClearIncoming?.();
    }
  }, [incomingBoard, onClearIncoming, setToast]);

  // 대상 웹툰 목록 동기화
  useEffect(() => {
    if (target !== NEW && !toons.some((t) => t.id === target)) {
      setTarget(NEW);
    }
  }, [toons, target]);

  const safeEpIdx = Math.min(activeEp, Math.max(0, board.episodes.length - 1));
  const currentEpisode = board.episodes[safeEpIdx] || board.episodes[0];
  const currentTargetWork = toons.find((t) => t.id === target);

  // 회차 조작
  const updateEpisode = (epIdx, mutate) => {
    setBoard((prev) => ({
      ...prev,
      episodes: prev.episodes.map((ep, i) => (i === epIdx ? mutate(ep) : ep)),
    }));
  };

  const addEpisode = () => {
    if (board.episodes.length >= MAX_EPISODES) {
      return setToast(`콘티 편집기는 최대 ${MAX_EPISODES}화까지 한 번에 편집할 수 있어요.`);
    }
    const nextNo = board.episodes.length + 1;
    setBoard((prev) => ({
      ...prev,
      episodes: [
        ...prev.episodes,
        {
          title: `${nextNo}화`,
          panels: [createEmptyPanel(0), createEmptyPanel(1), createEmptyPanel(2)],
        },
      ],
    }));
    setActiveEp(board.episodes.length);
  };

  const removeEpisode = (idx) => {
    if (board.episodes.length <= 1) return setToast("최소 1화는 있어야 해요.");
    setBoard((prev) => ({
      ...prev,
      episodes: prev.episodes.filter((_, i) => i !== idx),
    }));
    setActiveEp((prev) => Math.max(0, Math.min(prev, board.episodes.length - 2)));
  };

  // 컷 조작 (회당 2~12컷)
  const addPanel = () => {
    if (!currentEpisode) return;
    if (currentEpisode.panels.length >= MAX_PANELS) {
      return setToast(`회당 최대 ${MAX_PANELS}컷까지 추가할 수 있어요.`);
    }
    updateEpisode(safeEpIdx, (ep) => ({
      ...ep,
      panels: [...ep.panels, createEmptyPanel(ep.panels.length)],
    }));
  };

  const removePanel = (pi) => {
    if (!currentEpisode) return;
    if (currentEpisode.panels.length <= MIN_PANELS) {
      return setToast(`회당 최소 ${MIN_PANELS}컷은 유지해야 해요.`);
    }
    updateEpisode(safeEpIdx, (ep) => ({
      ...ep,
      panels: ep.panels.filter((_, i) => i !== pi),
    }));
  };

  const movePanel = (pi, dir) => {
    if (!currentEpisode) return;
    const pj = pi + dir;
    if (pj < 0 || pj >= currentEpisode.panels.length) return;
    updateEpisode(safeEpIdx, (ep) => {
      const next = [...ep.panels];
      [next[pi], next[pj]] = [next[pj], next[pi]];
      return { ...ep, panels: next };
    });
  };

  const patchPanel = (pi, patch) => {
    updateEpisode(safeEpIdx, (ep) => ({
      ...ep,
      panels: ep.panels.map((p, i) => (i === pi ? { ...p, ...patch } : p)),
    }));
  };

  const patchPanelDialogue = (pi, slot, who, text) => {
    updateEpisode(safeEpIdx, (ep) => ({
      ...ep,
      panels: ep.panels.map((p, i) => {
        if (i !== pi) return p;
        const say = Array.isArray(p.say) ? p.say.map((pair) => [...pair]) : [];
        while (say.length <= slot) say.push(["", ""]);
        say[slot] = [who, text];
        return { ...p, say };
      }),
    }));
  };

  const handlePanelBgFile = async (pi, file) => {
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      patchPanel(pi, { bgDataUrl: dataUrl });
    } catch (e) {
      setToast(e?.message || "배경 이미지를 읽지 못했어요.");
    }
  };

  // 위키백과 소재 조사 실행
  const runWikiSearch = async () => {
    setWikiLoading(true);
    setWikiError("");
    setWikiSelected({});
    try {
      const res = await searchKoreanWiki(wikiQuery, {
        fallbackText: [board.title, board.synopsis].filter(Boolean).join(" "),
        limit: 5,
      });
      setWikiResults(res.items);
      if (res.error) setWikiError(res.error);
    } finally {
      setWikiLoading(false);
    }
  };

  const addSelectedWikiNotes = () => {
    const chosen = wikiResults.filter((item) => wikiSelected[item.url || item.title]);
    if (chosen.length === 0) return setToast("추가할 위키백과 항목을 선택해 주세요.");
    setResearchNotes((prev) => mergeResearchNotes(prev, chosen));
    setWikiSelected({});
    setToast(`소재 노트에 위키백과 항목 ${chosen.length}건을 추가했어요.`);
  };

  const addManualNote = () => {
    if (!manualTitle.trim() && !manualBody.trim()) return setToast("직접 입력할 소재 내용을 적어 주세요.");
    setResearchNotes((prev) =>
      mergeResearchNotes(prev, [{ title: manualTitle.trim() || "직접 메모", extract: manualBody.trim(), url: "" }]),
    );
    setManualTitle("");
    setManualBody("");
    setToast("소재 노트에 직접 메모를 추가했어요.");
  };

  const applyNotesToSynopsis = () => {
    const summary = researchNotesToText(researchNotes);
    if (!summary) return;
    setBoard((prev) => ({
      ...prev,
      synopsis: prev.synopsis ? `${prev.synopsis}\n\n[소재 노트]\n${summary}` : summary,
    }));
    setToast("소재 노트를 작품 소개(발상)에 반영했어요.");
  };

  // 파이프(|) 대본 적용
  const applyPipeScript = () => {
    try {
      const parsed = parsePipeScript(pipeText, {
        title: board.title,
        author: user?.name || board.author,
        genres: board.genres,
        synopsis: board.synopsis,
      });
      setBoard(parsed);
      setActiveEp(0);
      setPipeOpen(false);
      setPreviewOpen(false);
      setToast(`대본에서 ${parsed.episodes.length}화를 불러왔어요.`);
    } catch (e) {
      setToast(e?.message || "대본을 해석하지 못했어요.");
    }
  };

  // 콘티 JSON 불러오기 / 내보내기 (scripts/webtoons/*.json 호환)
  const importJsonFile = async (file) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const norm = normalizeStoryboard(parsed, { enforceMinPanels: true });
      setBoard(norm);
      setActiveEp(0);
      setPreviewOpen(false);
      setToast(`콘티 JSON ‘${norm.title || file.name}’ (${norm.episodes.length}화)을 불러왔어요.`);
    } catch (e) {
      setToast(e?.message || "유효한 웹툰 콘티 JSON 파일이 아니에요.");
    }
  };

  const exportJsonFile = () => {
    try {
      const out = exportStoryboardJson({ ...board, author: user?.name || board.author });
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${out.id || "storyboard"}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setToast(`콘티 JSON (${out.episodes.length}화)을 내려받았어요.`);
    } catch (e) {
      setToast(e?.message || "콘티를 내보내지 못했어요.");
    }
  };

  // 스튜디오 내에서 바로 AI 콘티 생성
  const generateWithAI = async () => {
    const title = (currentTargetWork?.title || board.title || "").trim();
    if (!title) return setToast("먼저 웹툰 제목을 입력하거나 기존 웹툰을 골라 주세요.");
    const aiSettings = readAgentSettings(user, DEFAULT_SETTINGS);
    if (aiSettings.provider !== "openai" && !aiSettings.apiKey) {
      return setToast("아래 ‘AI 집필 에이전트’에서 API 키를 먼저 설정해 주세요.");
    }
    if (!aiSettings.model) {
      return setToast("아래 ‘AI 집필 에이전트’에서 모델 이름을 먼저 설정해 주세요.");
    }
    setBusy("AI가 콘티를 작성하는 중…");
    try {
      const notesText = researchNotesToText(researchNotes);
      const created = await writeStoryboard({
        settings: aiSettings,
        title,
        genres: currentTargetWork?.genres || board.genres,
        premise: [currentTargetWork?.synopsis || board.synopsis, notesText].filter(Boolean).join("\n"),
        episodes: Math.max(1, Math.min(MAX_EPISODES, board.episodes.length || 3)),
        panels: Math.max(MIN_PANELS, Math.min(MAX_PANELS, currentEpisode?.panels?.length || 4)),
        onStep: (st) => setBusy(`${st.label}${st.detail ? ` (${st.detail})` : ""}`),
      });
      created.author = user?.name || "";
      const norm = normalizeStoryboard(created, { enforceMinPanels: true });
      setBoard(norm);
      setActiveEp(0);
      setPreviewOpen(false);
      setToast(`AI 콘티 ${norm.episodes.length}화를 생성해 편집기에 채웠어요.`);
    } catch (e) {
      setToast(e?.message || "AI 콘티 생성에 실패했어요.");
    } finally {
      setBusy(null);
    }
  };

  // Canvas 미리보기 렌더링 (현재 선택 회차)
  const renderPreview = async () => {
    if (!currentEpisode) return;
    setBusy("Canvas 미리보기 합성 중…");
    try {
      const urls = [];
      for (let i = 0; i < currentEpisode.panels.length; i++) {
        const url = await renderPanelToDataUrl(currentEpisode.panels[i], {
          hue: board.hue,
          panelIndex: i,
          episodeNo: safeEpIdx + 1,
        });
        urls.push(url);
      }
      setPreviewUrls(urls);
      setPreviewOpen(true);
    } catch (e) {
      setToast(e?.message || "미리보기를 렌더링하지 못했어요.");
    } finally {
      setBusy(null);
    }
  };

  // 로컬 ComfyUI 연결 점검
  const checkComfy = async () => {
    setComfyStatus({ state: "run", msg: "연결 확인 중…" });
    try {
      await probeLocalComfyUI(comfyUrl);
      setComfyStatus({ state: "ok", msg: "로컬 ComfyUI 연결됨 (생성된 배경은 콘티 JSON 내보내기 후 gen_webtoon.py 또는 개별 배경 업로드로 함께 쓸 수 있어요)" });
    } catch (e) {
      setComfyStatus({ state: "err", msg: e.message });
    }
  };

  // Canvas 720×960 JPEG 합성 + IndexedDB 저장 + 원클릭 연재(예약 연재 포함)
  const publishCanvasStoryboard = async () => {
    const isNew = !currentTargetWork;
    const title = (isNew ? board.title : currentTargetWork.title).trim();
    if (!title) return setToast("웹툰 제목을 입력해 주세요.");

    const targetEps = publishScope === "current" ? [currentEpisode].filter(Boolean) : board.episodes;
    if (targetEps.length === 0) return setToast("연재할 회차가 없어요.");

    const novelId = isNew ? `tw-${Date.now().toString(36)}` : currentTargetWork.id;
    const writtenPrefixes = [];

    try {
      const totalPanels = targetEps.reduce((sum, ep) => sum + ep.panels.length, 0);
      let done = 0;
      setBusy(`Canvas 합성 중 (0/${totalPanels})`);

      const existing = isNew ? null : readJSON(KEYS.published, []).find((n) => n.id === novelId);
      if (!isNew && !existing) throw new Error("대상 웹툰 작품을 찾지 못했어요.");
      const baseNo = existing ? existing.episodes.length : 0;
      let cover = existing?.coverImage || null;

      const scheduleTimes = computeScheduledPublishTimes(targetEps.length, {
        mode: scheduleMode,
        startAt: Date.now(),
      });

      const addedEpisodes = [];
      for (let ei = 0; ei < targetEps.length; ei++) {
        const epSpec = targetEps[ei];
        const no = baseNo + ei + 1;
        const epId = `${novelId}-c${Date.now().toString(36)}${no}`;
        const epPrefix = `${novelId}/${epId}/`;
        writtenPrefixes.push(epPrefix);

        const images = [];
        const alt = [];
        for (let pi = 0; pi < epSpec.panels.length; pi++) {
          const panel = epSpec.panels[pi];
          const blob = await renderPanelToBlob(panel, {
            hue: board.hue,
            panelIndex: pi,
            episodeNo: no,
          });
          const key = `${epPrefix}${String(pi + 1).padStart(3, "0")}`;
          await putImage(key, blob);
          images.push(`idb:${key}`);
          alt.push(panelAltText(panel, pi));
          if (!cover && ei === 0 && pi === 0) {
            cover = await coverFromBlob(blob);
          }
          done++;
          setBusy(`Canvas 합성 중 (${done}/${totalPanels})`);
        }

        const publishAt = scheduleTimes[ei];
        addedEpisodes.push({
          id: epId,
          no,
          title: (epSpec.title || `${no}화`).trim() || `${no}화`,
          images,
          alt,
          views: 0,
          date: today(),
          ...(publishAt ? { publishAt } : {}),
        });
      }

      const list = readJSON(KEYS.published, []);
      let updated;
      let nextList;
      if (isNew) {
        updated = {
          id: novelId,
          source: "writer",
          draftId: null,
          title,
          author: user?.name || "익명 작가",
          owner: user?.email,
          kind: "웹툰",
          genres: board.genres,
          views: 0,
          hue: board.hue || Math.floor(Math.random() * 8),
          adult: false,
          aiAssisted: false,
          synopsis: board.synopsis.trim(),
          synopsisEdited: true,
          coverImage: cover,
          publishedAt: today(),
          updatedAt: today(),
          episodes: addedEpisodes,
        };
        nextList = [updated, ...list];
      } else {
        const fresh = list.find((n) => n.id === novelId);
        if (!fresh) throw new Error("대상 웹툰 작품을 찾지 못했어요.");
        const merged = [...fresh.episodes, ...addedEpisodes].map((e, i) => ({ ...e, no: i + 1 }));
        updated = { ...fresh, coverImage: cover, updatedAt: today(), episodes: merged };
        nextList = list.map((n) => (n.id === novelId ? updated : n));
      }

      if (!writeJSON(KEYS.published, nextList)) {
        throw new Error("QuotaExceededError: 브라우저 저장 공간이 모자라요.");
      }

      setTarget(novelId);
      const scheduledCount = addedEpisodes.filter((e) => e.publishAt).length;
      const schedNote = scheduledCount > 0 ? ` (예약 ${scheduledCount}화 포함)` : "";
      setToast(`‘${updated.title}’에 Canvas 합성 ${addedEpisodes.length}화(컷 ${totalPanels}장)를 바로 연재했어요!${schedNote}`);
    } catch (e) {
      if (isNew) await deleteImages(`${novelId}/`).catch(() => {});
      else {
        for (const prefix of writtenPrefixes) await deleteImages(prefix).catch(() => {});
      }
      setToast(String(e?.message || "").includes("Quota") ? "브라우저 저장 공간이 모자라요." : e?.message || "웹툰을 연재하지 못했어요.");
    } finally {
      setBusy(null);
    }
  };

  const previewScheduleTimes = useMemo(() => {
    const count = publishScope === "current" ? 1 : board.episodes.length;
    return computeScheduledPublishTimes(count, { mode: scheduleMode });
  }, [publishScope, board.episodes.length, scheduleMode]);

  return (
    <div className="space-y-5" data-testid="webtoon-studio">
      {/* 1. 대상 웹툰 & 기본 정보 */}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-muted-foreground">연재 대상 웹툰</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={field} aria-label="콘티 연재 대상 웹툰">
            <option value={NEW}>＋ 새 웹툰으로 바로 연재</option>
            {toons.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} — 지금 {t.episodes.length}화
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-muted-foreground">예약 연재 일정</span>
          <select
            value={scheduleMode}
            onChange={(e) => setScheduleMode(e.target.value)}
            className={field}
            data-testid="storyboard-schedule"
            aria-label="예약 연재 일정"
          >
            {SCHEDULE_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!currentTargetWork && (
        <div className="space-y-3 rounded-xl bg-muted/40 p-4 border border-border">
          <input
            value={board.title}
            onChange={(e) => setBoard((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="콘티 웹툰 제목"
            data-testid="storyboard-title"
            className={field}
          />
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  setBoard((prev) => ({
                    ...prev,
                    genres: prev.genres.includes(g) ? prev.genres.filter((x) => x !== g) : [...prev.genres, g],
                  }))
                }
                className={`rounded-full px-3 py-1 text-xs ${board.genres.includes(g) ? "bg-foreground text-background" : "border border-border bg-background"}`}
              >
                {g}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            value={board.synopsis}
            onChange={(e) => setBoard((prev) => ({ ...prev, synopsis: e.target.value }))}
            placeholder="작품 소개·소재 메모 (위키백과 소재 조사 결과를 여기에 반영할 수 있어요)"
            data-testid="storyboard-synopsis"
            className={`${field} resize-y`}
          />
        </div>
      )}

      {/* 2. 도구 바: 위키백과 소재 조사 · 파이프 대본 · AI 콘티 · JSON 불러오기/내보내기 */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnMuted} onClick={() => setWikiOpen((v) => !v)} data-testid="toggle-wiki-research">
          📚 위키백과 소재 조사 {researchNotes.length > 0 ? `(${researchNotes.length})` : ""}
        </button>
        <button type="button" className={btnMuted} onClick={() => setPipeOpen((v) => !v)} data-testid="toggle-pipe-script">
          📝 파이프(|) 대본 입력
        </button>
        <button type="button" className={btnMuted} disabled={!!busy} onClick={generateWithAI} data-testid="storyboard-ai-gen">
          ✨ AI 콘티 생성
        </button>
        <input
          ref={jsonInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="storyboard-import-json"
          onChange={async (e) => {
            await importJsonFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className={btnMuted} onClick={() => jsonInputRef.current?.click()}>
          콘티 JSON 불러오기
        </button>
        <button type="button" className={btnMuted} onClick={exportJsonFile} data-testid="storyboard-export-json">
          콘티 JSON 내보내기
        </button>
      </div>

      {/* 2-A. 한국어 위키백과 소재 조사 패널 */}
      {wikiOpen && (
        <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4" data-testid="wiki-research-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">한국어 위키백과 소재 조사</p>
            <span className="text-[11px] text-muted-foreground">검색 버튼을 누를 때만 검색어가 ko.wikipedia.org로 전송돼요.</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={wikiQuery}
              onChange={(e) => setWikiQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runWikiSearch()}
              placeholder="조사할 키워드 (비우면 제목·소개 앞 80자로 검색)"
              data-testid="wiki-query-input"
              className={field}
            />
            <button type="button" className={`${btnPrimary} shrink-0`} disabled={wikiLoading} onClick={runWikiSearch} data-testid="wiki-search-btn">
              {wikiLoading ? "검색 중…" : "위키백과 검색"}
            </button>
          </div>
          {wikiError && (
            <p className="text-xs text-amber-600 dark:text-amber-400" role="status">
              {wikiError}
            </p>
          )}
          {wikiResults.length > 0 && (
            <div className="space-y-2" data-testid="wiki-results">
              <ul className="space-y-2 max-h-56 overflow-y-auto">
                {wikiResults.map((item) => {
                  const key = item.url || item.title;
                  return (
                    <li key={key} className="rounded-lg border border-border bg-background p-3 text-xs space-y-1">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!wikiSelected[key]}
                          onChange={(e) => setWikiSelected((prev) => ({ ...prev, [key]: e.target.checked }))}
                          className="mt-0.5 accent-[var(--primary)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="font-bold text-foreground">{item.title}</span>
                          {item.extract && <span className="block text-muted-foreground mt-0.5">{item.extract}</span>}
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-[11px] text-primary underline mt-1 break-all"
                          >
                            {item.url}
                          </a>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={btnPrimary} onClick={addSelectedWikiNotes} data-testid="wiki-add-selected">
                선택한 항목 소재 노트에 추가
              </button>
            </div>
          )}

          {/* 오프라인/직접 입력 폴백 */}
          <div className="border-t border-border pt-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">직접 소재 메모 추가 (오프라인에서도 사용 가능)</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="소재 제목 (예: 조선시대 야경꾼)"
                data-testid="wiki-manual-title"
                className={field}
              />
              <input
                value={manualBody}
                onChange={(e) => setManualBody(e.target.value)}
                placeholder="핵심 메모"
                data-testid="wiki-manual-body"
                className={`${field} sm:col-span-2`}
              />
            </div>
            <button type="button" className={btnMuted} onClick={addManualNote} data-testid="wiki-manual-add">
              ＋ 직접 메모 추가
            </button>
          </div>

          {researchNotes.length > 0 && (
            <div className="border-t border-border pt-3 space-y-2" data-testid="wiki-notes-list">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">수집된 소재 노트 ({researchNotes.length}건)</p>
                <button type="button" className={btnMuted} onClick={applyNotesToSynopsis}>
                  작품 소개에 반영
                </button>
              </div>
              <ul className="space-y-1.5">
                {researchNotes.map((note) => (
                  <li key={note.id} className="flex items-start justify-between gap-2 rounded-lg bg-background border border-border px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{note.title}</p>
                      {note.extract && <p className="text-muted-foreground mt-0.5">{note.extract}</p>}
                      {note.url && (
                        <a href={note.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-primary underline break-all">
                          출처 보기
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-red-500 shrink-0"
                      onClick={() => setResearchNotes((prev) => prev.filter((x) => x.id !== note.id))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 2-B. 파이프(|) 구분 대본 입력 패널 */}
      {pipeOpen && (
        <div className="space-y-2.5 rounded-xl border border-border bg-muted/40 p-4" data-testid="pipe-script-panel">
          <p className="text-sm font-bold">파이프(|) 구분 대본으로 콘티 채우기</p>
          <p className="text-xs text-muted-foreground">
            형식 예: <code>회차제목 | 장면 묘사 | 화자 | 대사 | 해설</code> 또는 <code># 1화 제목</code> 아래 <code>장면 | 화자 | 대사 | 해설</code>
          </p>
          <textarea
            rows={5}
            value={pipeText}
            onChange={(e) => setPipeText(e.target.value)}
            placeholder={
              "1화 새벽 손님 | 비 내리는 편의점 외경 | | | 새벽 2시, 첫 야간 알바.\n1화 새벽 손님 | 카운터에 앉은 검은 고양이 | 나비 | 점장이다. 말 조심해! | \n2화 구미호의 컵라면 | 라면 매대 앞 손님 | 구미호 | 매운 걸로 세 개. | "
            }
            data-testid="pipe-script-input"
            className={`${field} font-mono text-xs resize-y`}
          />
          <div className="flex justify-end gap-2">
            <button type="button" className={btnMuted} onClick={() => setPipeOpen(false)}>
              닫기
            </button>
            <button type="button" className={btnPrimary} onClick={applyPipeScript} data-testid="pipe-script-apply">
              대본을 콘티 표에 적용
            </button>
          </div>
        </div>
      )}

      {/* 3. 다회차 탭 (최대 10화) */}
      <div className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {board.episodes.map((ep, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setActiveEp(idx);
                setPreviewOpen(false);
              }}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                safeEpIdx === idx ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {idx + 1}화 ({ep.panels.length}컷)
            </button>
          ))}
          {board.episodes.length < MAX_EPISODES && (
            <button type="button" className={btnMuted} onClick={addEpisode} data-testid="storyboard-add-episode">
              ＋ 회차 추가 ({board.episodes.length}/{MAX_EPISODES})
            </button>
          )}
        </div>

        {currentEpisode && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={currentEpisode.title}
                onChange={(e) =>
                  updateEpisode(safeEpIdx, (ep) => ({
                    ...ep,
                    title: e.target.value,
                  }))
                }
                placeholder={`${safeEpIdx + 1}화 제목`}
                aria-label="현재 회차 제목"
                data-testid="storyboard-ep-title"
                className={`${field} flex-1 min-w-[180px]`}
              />
              <button
                type="button"
                className={btnMuted}
                disabled={currentEpisode.panels.length >= MAX_PANELS}
                onClick={addPanel}
                data-testid="storyboard-add-panel"
              >
                ＋ 컷 추가 ({currentEpisode.panels.length}/{MAX_PANELS})
              </button>
              {board.episodes.length > 1 && (
                <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => removeEpisode(safeEpIdx)}>
                  이 회차 삭제
                </button>
              )}
            </div>

            {/* 컷 표 편집기 (2~12컷) */}
            <div className="space-y-2.5">
              {currentEpisode.panels.map((panel, pi) => {
                const firstSay = panel.say?.[0] || ["", ""];
                const secondSay = panel.say?.[1] || null;
                return (
                  <div
                    key={panel._key || pi}
                    className="rounded-lg border border-border bg-muted/30 p-3 space-y-2"
                    data-testid="storyboard-panel-row"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-primary">
                        {safeEpIdx + 1}화 · {pi + 1}컷
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:border-foreground/40">
                          {panel.bgDataUrl ? "배경 바꾸기" : "배경 이미지"}
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            data-testid="panel-bg-input"
                            onChange={async (e) => {
                              await handlePanelBgFile(pi, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {panel.bgDataUrl && (
                          <button
                            type="button"
                            className="rounded-full border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground hover:text-red-500"
                            onClick={() => patchPanel(pi, { bgDataUrl: null })}
                          >
                            배경 지우기
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`${pi + 1}컷 위로`}
                          disabled={pi === 0}
                          onClick={() => movePanel(pi, -1)}
                          className="rounded border border-border bg-background px-2 py-0.5 disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`${pi + 1}컷 아래로`}
                          disabled={pi === currentEpisode.panels.length - 1}
                          onClick={() => movePanel(pi, 1)}
                          className="rounded border border-border bg-background px-2 py-0.5 disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          aria-label={`${pi + 1}컷 삭제`}
                          disabled={currentEpisode.panels.length <= MIN_PANELS}
                          onClick={() => removePanel(pi)}
                          className="rounded border border-border bg-background px-2 py-0.5 text-red-500 disabled:opacity-30"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-2 md:grid-cols-12">
                      <input
                        value={panel.scene}
                        onChange={(e) => patchPanel(pi, { scene: e.target.value })}
                        placeholder="장면(scene): 예) 비 내리는 새벽 편의점 앞"
                        aria-label={`${pi + 1}컷 장면`}
                        className={`${field} md:col-span-4`}
                      />
                      <input
                        value={firstSay[0]}
                        onChange={(e) => patchPanelDialogue(pi, 0, e.target.value, firstSay[1])}
                        placeholder="화자(who)"
                        aria-label={`${pi + 1}컷 화자`}
                        className={`${field} md:col-span-2`}
                      />
                      <input
                        value={firstSay[1]}
                        onChange={(e) => patchPanelDialogue(pi, 0, firstSay[0], e.target.value)}
                        placeholder="대사(say): ! 로 끝나면 외침 말풍선"
                        aria-label={`${pi + 1}컷 대사`}
                        className={`${field} md:col-span-3`}
                      />
                      <input
                        value={panel.narr}
                        onChange={(e) => patchPanel(pi, { narr: e.target.value })}
                        placeholder="해설(narration)"
                        aria-label={`${pi + 1}컷 해설`}
                        className={`${field} md:col-span-3`}
                      />
                    </div>

                    {secondSay ? (
                      <div className="grid gap-2 md:grid-cols-12">
                        <div className="md:col-span-4 flex items-center text-[11px] text-muted-foreground">두 번째 말풍선</div>
                        <input
                          value={secondSay[0]}
                          onChange={(e) => patchPanelDialogue(pi, 1, e.target.value, secondSay[1])}
                          placeholder="화자 2"
                          className={`${field} md:col-span-2`}
                        />
                        <input
                          value={secondSay[1]}
                          onChange={(e) => patchPanelDialogue(pi, 1, secondSay[0], e.target.value)}
                          placeholder="대사 2"
                          className={`${field} md:col-span-5`}
                        />
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-red-500 md:col-span-1"
                          onClick={() => patchPanel(pi, { say: [firstSay] })}
                        >
                          제거
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="text-[11px] text-muted-foreground underline hover:text-foreground"
                        onClick={() => patchPanelDialogue(pi, 1, "", "")}
                      >
                        ＋ 두 번째 말풍선 추가
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. 선택적 로컬 ComfyUI 연동 안내 */}
      <details className="rounded-xl border border-border bg-muted/20 px-4 py-3 text-xs">
        <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
          선택: 로컬 ComfyUI 연동 확인 ({comfyUrl})
        </summary>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input value={comfyUrl} onChange={(e) => setComfyUrl(e.target.value)} placeholder="http://127.0.0.1:8188" className={field} />
          <button type="button" className={`${btnMuted} shrink-0`} onClick={checkComfy}>
            ComfyUI 연결 확인
          </button>
        </div>
        {comfyStatus && (
          <p className={`mt-2 ${comfyStatus.state === "ok" ? "text-emerald-600" : comfyStatus.state === "err" ? "text-red-500" : "text-muted-foreground"}`}>
            {comfyStatus.msg}
          </p>
        )}
      </details>

      {/* 5. 미리보기 및 Canvas 말풍선 합성 바로 연재 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 p-4 border border-border">
        <div className="space-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" name="publishScope" checked={publishScope === "all"} onChange={() => setPublishScope("all")} />
              전체 {board.episodes.length}화 연재
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" name="publishScope" checked={publishScope === "current"} onChange={() => setPublishScope("current")} />
              현재 {safeEpIdx + 1}화만 연재
            </label>
          </div>
          {scheduleMode !== "immediate" && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              예약 공개 예정:{" "}
              {previewScheduleTimes
                .slice(0, 3)
                .map((ts, i) => `${i + 1}화(${ts ? formatPublishAt(ts) : "즉시"})`)
                .join(" · ")}
              {previewScheduleTimes.length > 3 ? " …" : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnMuted} disabled={!!busy} onClick={renderPreview} data-testid="storyboard-preview-btn">
            Canvas 미리보기
          </button>
          <button type="button" className={btnPrimary} disabled={!!busy} onClick={publishCanvasStoryboard} data-testid="storyboard-publish-btn">
            {busy || "Canvas 합성 후 바로 연재"}
          </button>
        </div>
      </div>

      {previewOpen && previewUrls.length > 0 && (
        <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4" data-testid="storyboard-preview">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">
              {safeEpIdx + 1}화 Canvas 미리보기 (720×960 JPEG · 컷 {previewUrls.length}장)
            </p>
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setPreviewOpen(false)}>
              닫기
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {previewUrls.map((url, i) => (
              <figure key={i} className="overflow-hidden rounded-lg border border-border bg-black">
                <img src={url} alt={`${safeEpIdx + 1}화 ${i + 1}컷 미리보기`} className="w-full aspect-[3/4] object-cover" />
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
