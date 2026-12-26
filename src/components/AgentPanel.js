"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  PROVIDERS,
  callLLM,
  draftSynopsis,
  findWriterWikiEntries,
  textOf,
  writeEpisode,
  writeStoryboard,
} from "@/lib/agent";
import { agentDraftsKey, agentSettingsKey, getAccountScope, migrateLegacyAgentData } from "@/lib/agent-storage.mjs";
import { GENRES } from "@/lib/novels";
import { KEYS, readJSON, useStored, writeJSON } from "@/lib/store";

const btn = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-muted text-muted-foreground hover:text-foreground`;
const field = "w-full p-3 rounded-lg bg-background border border-input focus:ring-2 focus:ring-primary outline-none";

const NEW = "__new__";

function StepRow({ s }) {
  const icon = s.status === "done" ? "✓" : s.status === "error" ? "!" : "…";
  const tone = s.status === "done" ? "text-emerald-600" : s.status === "error" ? "text-red-500" : "text-foreground animate-pulse";
  return (
    <li className="flex gap-2 text-sm">
      <span className={`w-4 shrink-0 font-bold ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="font-medium">{s.label}</span>
        {s.detail && <span className="block truncate text-xs text-muted-foreground">{s.detail}</span>}
      </span>
    </li>
  );
}

const NO_DRAFTS = [];

export default function AgentPanel({ user, published: all, onStoryboardReady, setToast }) {
  // 웹툰은 글 회차를 이어 쓰지 않는다 (콘티 만들기에는 고를 수 있게 따로 둔다)
  const published = useMemo(() => all.filter((n) => n.kind !== "웹툰"), [all]);
  const scope = getAccountScope(user);
  const settingsKey = agentSettingsKey(scope);
  const draftsKey = agentDraftsKey(scope);

  // 기존 단일 키(mn_agent_settings, mn_agent_drafts) 데이터가 있으면 현재 계정 격리 키로 안전하게 이관한다
  useEffect(() => {
    migrateLegacyAgentData(user);
  }, [scope, user]);

  const [settings, setSettings] = useStored(settingsKey, DEFAULT_SETTINGS);
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const set = (patch) => setSettings({ ...s, ...patch });

  const [target, setTarget] = useState(published[0]?.id || NEW);
  const [newWork, setNewWork] = useState({ title: "", genres: [], premise: "" });
  const [direction, setDirection] = useState("");
  const [count, setCount] = useState(1);
  const [autoPublish, setAutoPublish] = useState(false);
  const [useWiki, setUseWiki] = useState(true);
  const [wikiTick, setWikiTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState([]);
  const [streamPreview, setStreamPreview] = useState(null); // { label, text }
  // 초안은 계정별로 격리해 이 브라우저에 남겨 둔다 (화면을 닫아도 사라지지 않게)
  const [drafts, saveDrafts] = useStored(draftsKey, NO_DRAFTS);
  const setDrafts = (fn) => saveDrafts((old) => (typeof fn === "function" ? fn(old || []) : fn));
  const [probe, setProbe] = useState(null); // 연결 시험 결과
  const [open, setOpen] = useState(null);
  const [boardEps, setBoardEps] = useState(10);
  const abort = useRef(null);
  const prevScopeRef = useRef(scope);
  const prevCountRef = useRef(published.length);

  // 집필실 서재가 갱신되면 위키 설정 건수도 다시 감지한다
  useEffect(() => {
    const bump = () => setWikiTick((v) => v + 1);
    const onStorage = (e) => {
      if (!e.key || e.key === "novel_like_library") bump();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", bump);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", bump);
    };
  }, []);

  // 계정 전환이나 작품 추가/삭제 시 대상 작품(target)을 유효한 목록으로 즉시 재동기화한다
  useEffect(() => {
    const scopeChanged = prevScopeRef.current !== scope;
    const hadNone = prevCountRef.current === 0 && published.length > 0;
    prevScopeRef.current = scope;
    prevCountRef.current = published.length;

    if (scopeChanged) {
      setTarget(published[0]?.id || NEW);
      setOpen(null);
      setProbe(null);
      return;
    }
    setTarget((prev) => {
      if (prev === NEW) {
        return hadNone && !newWork.title.trim() ? published[0].id : NEW;
      }
      return published.some((n) => n.id === prev) ? prev : published[0]?.id || NEW;
    });
  }, [scope, published, newWork.title]);

  const targetNovel = published.find((n) => n.id === target);
  const prov = PROVIDERS[s.provider] || PROVIDERS.anthropic;

  const detectedWikiEntries = useMemo(() => {
    void wikiTick;
    const candidate = targetNovel || (newWork.title.trim() ? { title: newWork.title.trim(), draftId: null } : null);
    return candidate ? findWriterWikiEntries(candidate) : [];
  }, [targetNovel, newWork.title, wikiTick]);

  const saveNovel = (novel) => {
    const list = readJSON(KEYS.published, []);
    const next = list.some((n) => n.id === novel.id) ? list.map((n) => (n.id === novel.id ? novel : n)) : [novel, ...list];
    writeJSON(KEYS.published, next);
  };

  const publishDraft = (d) => {
    const list = readJSON(KEYS.published, []);
    const novel = list.find((n) => n.id === d.novelId);
    if (!novel) return setToast("작품을 찾지 못했어요.");
    const ep = { ...d.ep, no: novel.episodes.length + 1 };
    saveNovel({ ...novel, aiAssisted: true, updatedAt: ep.date, episodes: [...novel.episodes, ep] });
    setDrafts((all) => all.map((x) => (x.ep.id === d.ep.id ? { ...x, published: true } : x)));
    setToast(`‘${novel.title}’ ${ep.no}화를 연재했어요.`);
  };

  const handleStream = ({ label, text }) => {
    setStreamPreview({ label, text });
  };

  const run = async () => {
    setRunning(true);
    setSteps([]);
    setStreamPreview(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    const onStep = (st) =>
      setSteps((all) => {
        const i = all.findIndex((x) => x.key === `${st.no}-${st.id}`);
        const row = { ...st, key: `${st.no}-${st.id}` };
        return i >= 0 ? all.map((x, j) => (j === i ? row : x)) : [...all, row];
      });
    try {
      // 대상 작품 준비 (새 작품이면 만들어 둔다)
      let novel = targetNovel;
      if (!novel) {
        if (!newWork.title.trim()) throw new Error("새 작품 제목을 넣어 주세요.");
        onStep({ no: 0, id: "synopsis", label: "작품 소개 쓰기", status: "run" });
        const synopsis =
          newWork.premise.trim().length > 80
            ? newWork.premise.trim()
            : await draftSynopsis({
                settings: s,
                title: newWork.title,
                genres: newWork.genres,
                premise: newWork.premise,
                onStream: handleStream,
                signal: ctrl.signal,
              });
        onStep({ no: 0, id: "synopsis", label: "작품 소개 쓰기", status: "done", detail: synopsis });
        const today = new Date();
        novel = {
          id: `ag-${Date.now().toString(36)}`,
          source: "writer",
          draftId: null,
          title: newWork.title.trim(),
          author: user?.name || "익명 작가",
          owner: user?.email,
          kind: "소설",
          genres: newWork.genres,
          views: 0,
          hue: Math.floor(Math.random() * 8),
          adult: false,
          aiAssisted: true,
          synopsis,
          synopsisEdited: true,
          publishedAt: `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`,
          episodes: [],
        };
        saveNovel(novel);
        setTarget(novel.id);
      }
      // 회차를 차례로 쓴다. 앞에서 쓴 회차를 다음 회차의 맥락에 넣는다.
      let work = { ...novel, episodes: [...novel.episodes] };
      for (let i = 0; i < count; i++) {
        const no = work.episodes.length + 1;
        const ep = await writeEpisode({
          settings: s,
          novel: work,
          direction: i === 0 ? direction : "",
          useWiki,
          onStream: handleStream,
          signal: ctrl.signal,
          onStep: (st) => onStep({ ...st, no }),
        });
        work = { ...work, episodes: [...work.episodes, ep] };
        const d = { novelId: work.id, novelTitle: work.title, ep, published: autoPublish };
        if (autoPublish) {
          const fresh = readJSON(KEYS.published, []).find((n) => n.id === work.id) || work;
          saveNovel({ ...fresh, aiAssisted: true, updatedAt: ep.date, episodes: [...fresh.episodes, { ...ep, no: fresh.episodes.length + 1 }] });
        }
        setDrafts((all) => [d, ...all]);
      }
      setToast(autoPublish ? `${count}화를 쓰고 바로 연재했어요.` : `${count}화 초안을 썼어요. 읽어 보고 연재해 주세요.`);
    } catch (e) {
      setToast(e.name === "AbortError" ? "에이전트를 멈췄어요." : e.message);
    } finally {
      setRunning(false);
      abort.current = null;
    }
  };

  // 웹툰 콘티 만들기 (콘티 스튜디오 편집기 전달 + JSON 다운로드)
  const makeBoard = async () => {
    const title = targetNovel?.title || newWork.title.trim();
    if (!title) return setToast("작품을 고르거나 새 작품 제목을 넣어 주세요.");
    setRunning(true);
    setSteps([]);
    setStreamPreview(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const board = await writeStoryboard({
        settings: s,
        title,
        genres: targetNovel?.genres || newWork.genres,
        premise: [targetNovel?.synopsis || newWork.premise, direction].filter(Boolean).join(" "),
        episodes: boardEps,
        onStream: handleStream,
        signal: ctrl.signal,
        onStep: (st) =>
          setSteps((all) => {
            const i = all.findIndex((x) => x.key === st.id);
            const row = { ...st, key: st.id };
            return i >= 0 ? all.map((x, j) => (j === i ? row : x)) : [...all, row];
          }),
      });
      board.author = user?.name || "";
      if (typeof onStoryboardReady === "function") {
        onStoryboardReady(board);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(board, null, 1)], { type: "application/json" }));
        a.download = `${board.id}.json`;
        a.click();
        setToast(`콘티 ${board.episodes.length}화를 파일로 받았어요. scripts/webtoons 폴더에 넣고 제작 도구를 돌리세요.`);
      }
    } catch (e) {
      setToast(e.name === "AbortError" ? "에이전트를 멈췄어요." : e.message);
    } finally {
      setRunning(false);
      abort.current = null;
    }
  };

  const ready = (prov.needsKey ? !!s.apiKey : true) && !!String(s.model || "").trim();

  // AI 연결 시험: 짧은 질문 하나를 보내 답이 오는지 본다 (15초 안에)
  const testConnection = async () => {
    setProbe({ status: "run" });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const out = await callLLM(s, "한 단어로만 답합니다.", "연결 시험입니다. ‘좋아요’라고만 답하세요.", { maxTokens: 20, signal: ctrl.signal });
      setProbe({ status: "ok", text: out.trim().slice(0, 40) || "(빈 답)" });
    } catch (e) {
      const local = /localhost|127\.0\.0\.1|192\.168\./.test(s.baseUrl || "");
      const why =
        e.name === "AbortError"
          ? "15초 안에 답이 없어요."
          : e.message === "Failed to fetch"
            ? "서버에 닿지 못했어요."
            : e.message;
      setProbe({
        status: "error",
        text: `${why}${local ? " 로컬 서버라면 브라우저가 묻는 ‘로컬 네트워크 접근’을 허용하고, Ollama는 OLLAMA_ORIGINS=* 로 켜 주세요." : ""}`,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const handleProviderChange = (nextProvider) => {
    const nextProv = PROVIDERS[nextProvider] || PROVIDERS.anthropic;
    set({
      provider: nextProvider,
      model: nextProv.defaultModel ?? "",
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. AI 연결 */}
      <div className="rounded-xl border border-border p-5 space-y-3">
        <p className="text-sm font-bold">1. AI 연결</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">AI 종류</span>
            <select
              value={s.provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className={field}
              data-testid="agent-provider"
            >
              {Object.entries(PROVIDERS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <div className="block">
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">모델 (추천 선택 또는 직접 입력)</span>
              <input
                value={s.model}
                onChange={(e) => set({ model: e.target.value })}
                placeholder={prov.placeholder || "모델 이름 입력"}
                data-testid="agent-model-input"
                className={field}
              />
            </label>
            {prov.models.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="agent-model-chips">
                {prov.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set({ model: m })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                      s.model === m
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-muted/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
          {s.provider === "openai" && (
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-muted-foreground">서버 주소</span>
              <input value={s.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://api.openai.com/v1 또는 http://localhost:11434/v1" className={field} />
            </label>
          )}
          <label className="block md:col-span-2">
            <span className="mb-1 block text-xs text-muted-foreground">API 키 {prov.needsKey ? "" : "(로컬 서버면 비워 두세요)"}</span>
            <input type="password" autoComplete="off" value={s.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder="sk-..." className={field} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnMuted} disabled={!ready || probe?.status === "run"} onClick={testConnection}>
            {probe?.status === "run" ? "확인 중…" : "연결 시험"}
          </button>
          {probe?.status === "ok" && <span className="text-xs font-bold text-emerald-600">연결됐어요 · 답: {probe.text}</span>}
          {probe?.status === "error" && <span className="text-xs text-red-500">{probe.text}</span>}
        </div>
        <p className="text-[11px] text-muted-foreground">
          키는 이 브라우저에만 저장되고, 글을 쓸 때 고른 AI 서비스로만 바로 보내져요. 사용 요금은 그 서비스 계정으로 청구돼요.
        </p>
      </div>

      {/* 2. 무엇을 쓸지 */}
      <div className="rounded-xl border border-border p-5 space-y-3">
        <p className="text-sm font-bold">2. 무엇을 쓸까요</p>
        <select value={target} onChange={(e) => setTarget(e.target.value)} className={field}>
          {published.map((n) => (
            <option key={n.id} value={n.id}>
              {n.title} — 다음 {n.episodes.length + 1}화 쓰기
            </option>
          ))}
          <option value={NEW}>＋ 새 작품 시작하기</option>
        </select>
        {!targetNovel && (
          <div className="space-y-3 rounded-lg bg-muted/50 p-4">
            <input value={newWork.title} onChange={(e) => setNewWork({ ...newWork, title: e.target.value })} placeholder="새 작품 제목" className={field} />
            <div className="flex flex-wrap gap-1.5">
              {GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    setNewWork({ ...newWork, genres: newWork.genres.includes(g) ? newWork.genres.filter((x) => x !== g) : [...newWork.genres, g] })
                  }
                  className={`rounded-full px-3 py-1 text-xs ${newWork.genres.includes(g) ? "bg-foreground text-background" : "border border-border bg-background"}`}
                >
                  {g}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={newWork.premise}
              onChange={(e) => setNewWork({ ...newWork, premise: e.target.value })}
              placeholder="발상이나 줄거리 (짧으면 AI가 작품 소개를 써 줘요)"
              className={`${field} resize-y`}
            />
          </div>
        )}
        <textarea
          rows={3}
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
          placeholder="이번 회차에서 일어났으면 하는 일 (비워 두면 흐름에 맞게 이어 써요)"
          className={`${field} resize-y`}
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <label className="flex items-center gap-2">
            분량
            <select value={s.length} onChange={(e) => set({ length: Number(e.target.value) })} className="rounded-lg border border-input bg-background px-2 py-1.5">
              {[2500, 4000, 5500].map((n) => (
                <option key={n} value={n}>
                  약 {n.toLocaleString("en-US")}자
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            회차 수
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-lg border border-input bg-background px-2 py-1.5">
              {[1, 2, 3, 5].map((n) => (
                <option key={n} value={n}>
                  {n}화
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={autoPublish} onChange={(e) => setAutoPublish(e.target.checked)} />
            다 쓰면 바로 연재
          </label>
          <label className="flex cursor-pointer items-center gap-2" data-testid="agent-wiki-status">
            <input
              type="checkbox"
              checked={useWiki}
              onChange={(e) => setUseWiki(e.target.checked)}
              data-testid="agent-use-wiki"
            />
            <span>
              집필실 위키 연동{" "}
              <span className={`text-xs font-bold ${detectedWikiEntries.length > 0 ? "text-primary" : "text-muted-foreground"}`}>
                ({detectedWikiEntries.length > 0 ? `설정 ${detectedWikiEntries.length}건 감지` : "감지된 설정 없음"})
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* 3. 실행 */}
      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <button type="button" className={btnMuted} onClick={() => abort.current?.abort()}>
            멈추기
          </button>
        ) : (
          <button type="button" className={btnPrimary} disabled={!ready} onClick={run}>
            ✨ 에이전트로 {count}화 쓰기
          </button>
        )}
        {!running && (
          <span className="flex items-center gap-1.5">
            <button type="button" className={btnMuted} disabled={!ready} onClick={makeBoard}>
              🎨 웹툰 콘티 만들어 편집기로 보내기
            </button>
            <select value={boardEps} onChange={(e) => setBoardEps(Number(e.target.value))} className="rounded-lg border border-input bg-background px-2 py-1.5 text-sm">
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>{n}화</option>
              ))}
            </select>
          </span>
        )}
        {!ready && <span className="text-xs text-muted-foreground">먼저 AI 연결을 채워 주세요.</span>}
        <span className="text-xs text-muted-foreground">회차마다 기획 → 집필 → 퇴고 → 맞춤법 → 요약 순서로 진행돼요.</span>
      </div>

      {steps.length > 0 && (
        <ul className="space-y-1.5 rounded-xl bg-muted/50 p-4">
          {steps.map((st) => (
            <StepRow key={st.key} s={st} />
          ))}
        </ul>
      )}

      {streamPreview?.text && (
        <div className="rounded-xl border border-primary/40 bg-muted/30 p-4 space-y-2" data-testid="agent-stream-preview">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-primary">
              {running ? `실시간 생성 미리보기 · ${streamPreview.label}` : `마지막 생성 미리보기 · ${streamPreview.label}`}
            </span>
            {!running && (
              <button type="button" className="text-muted-foreground underline" onClick={() => setStreamPreview(null)}>
                닫기
              </button>
            )}
          </div>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-serif text-xs leading-6 text-foreground/90">
            {streamPreview.text}
          </pre>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-bold">에이전트가 쓴 회차</p>
          {drafts.map((d, i) => (
            <div key={d.ep.id} className="rounded-xl border border-border">
              <div className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{d.novelTitle}</p>
                  <p className="font-bold">
                    {d.ep.no}화 {d.ep.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.ep.charCount.toLocaleString("en-US")}자 · {d.ep.summary}
                  </p>
                </div>
                <button type="button" className={btnMuted} onClick={() => setOpen(open === i ? null : i)}>
                  {open === i ? "접기" : "읽어 보기"}
                </button>
                {d.published ? (
                  <span className="text-xs font-bold text-emerald-600">연재됨</span>
                ) : (
                  <>
                    <button type="button" className={btnPrimary} onClick={() => publishDraft(d)}>
                      연재하기
                    </button>
                    <button type="button" className={`${btnMuted} hover:text-red-500`} onClick={() => setDrafts((all) => all.filter((x) => x.ep.id !== d.ep.id))}>
                      버리기
                    </button>
                  </>
                )}
              </div>
              {open === i && (
                <div className="max-h-[480px] overflow-y-auto whitespace-pre-wrap border-t border-border px-5 py-4 font-serif text-[15px] leading-8">
                  {textOf(d.ep)}
                </div>
              )}
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">
            초안은 이 브라우저에 남아 있어요. 마음에 드는 회차는 ‘연재하기’로 올리고, 연재한 뒤에도 ‘연재 중인 작품 → 회차 관리’에서 고칠 수 있어요. 연재한 회차는 작품 페이지에서 ‘AI 협업’ 표시와 함께 보여요.
          </p>
        </div>
      )}
    </div>
  );
}
