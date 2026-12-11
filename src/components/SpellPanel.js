"use client";
import { useMemo, useState } from "react";
import { applyFixes, checkNovel, checkText, getAtPath, setAtPath } from "@/lib/spell";

const btn = "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition";

// 글 안에서 고칠 곳을 표시한다 (틀린 부분 밑줄 → 고친 표기)
export function Highlighted({ text, issues, showFix = false }) {
  const parts = [];
  let pos = 0;
  issues.forEach((f, i) => {
    if (f.start > pos) parts.push(<span key={`t${i}`}>{text.slice(pos, f.start)}</span>);
    parts.push(
      <span key={`m${i}`} title={f.message}>
        <mark className="bg-red-500/15 text-red-600 dark:text-red-300 underline decoration-wavy decoration-red-400 underline-offset-4 rounded-sm px-0.5">
          {f.original === " " || f.original.trim() === "" ? "␣" : f.original}
        </mark>
        {showFix && <span className="text-emerald-600 dark:text-emerald-400 font-bold"> → {f.suggestion || "(지움)"}</span>}
      </span>,
    );
    pos = f.end;
  });
  if (pos < text.length) parts.push(<span key="end">{text.slice(pos)}</span>);
  return <>{parts}</>;
}

function snippet(text, issue, pad = 18) {
  const from = Math.max(0, issue.start - pad);
  const to = Math.min(text.length, issue.end + pad);
  return {
    pre: (from > 0 ? "…" : "") + text.slice(from, issue.start),
    post: text.slice(issue.end, to) + (to < text.length ? "…" : ""),
  };
}

// 글을 붙여 넣고 바로 고쳐 보는 검사기
export function SpellChecker() {
  const [text, setText] = useState("");
  const issues = useMemo(() => checkText(text), [text]);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="검사할 글을 붙여 넣어 보세요. 예) 몇일 뒤에 다시 올께요. 그러면 안되요."
        className="w-full p-4 rounded-xl bg-background border border-input focus:ring-2 focus:ring-primary outline-none resize-y leading-relaxed"
      />
      {text.trim() && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {issues.length ? (
                <>
                  고칠 곳 <b className="text-primary">{issues.length}</b>곳을 찾았어요.
                </>
              ) : (
                "고칠 곳을 찾지 못했어요. 👍"
              )}
            </p>
            {issues.length > 0 && (
              <div className="flex gap-2">
                <button type="button" className={`${btn} bg-primary text-primary-foreground hover:opacity-90`} onClick={() => setText(applyFixes(text, issues))}>
                  모두 고치기
                </button>
                <button
                  type="button"
                  className={`${btn} bg-muted text-muted-foreground hover:text-foreground`}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(applyFixes(text, issues));
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch {}
                  }}
                >
                  {copied ? "복사했어요" : "고친 글 복사"}
                </button>
              </div>
            )}
          </div>
          {issues.length > 0 && (
            <>
              <div className="p-4 rounded-xl bg-muted/40 border border-border leading-loose whitespace-pre-wrap text-[15px]">
                <Highlighted text={text} issues={issues} />
              </div>
              <ul className="space-y-2">
                {issues.map((f) => (
                  <li key={`${f.start}-${f.rule}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="line-through text-red-500">{f.original.trim() === "" ? "빈칸" : f.original}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{f.suggestion || "(지움)"}</span>
                    <span className="text-xs text-muted-foreground">{f.message}</span>
                    <button
                      type="button"
                      className={`${btn} ml-auto bg-muted text-muted-foreground hover:text-foreground`}
                      onClick={() => setText(applyFixes(text, [f]))}
                    >
                      고치기
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// 연재 중인 작품 전체를 훑어 고칠 곳을 보여 주고, 하나씩 또는 한꺼번에 고친다
export function NovelSpellPanel({ novel, onChange }) {
  const items = useMemo(() => checkNovel(novel), [novel]);
  const [ignored, setIgnored] = useState(() => new Set());
  const key = (it) => `${JSON.stringify(it.path)}@${it.issue.start}:${it.issue.original}`;
  const shown = items.filter((it) => !ignored.has(key(it)));

  const fixOne = (it) => {
    const current = getAtPath(novel, it.path);
    if (current !== it.text) return;
    onChange(setAtPath(novel, it.path, applyFixes(current, [it.issue])));
  };
  const fixAllShown = () => {
    let n = novel;
    const groups = new Map();
    for (const it of shown) {
      const k = JSON.stringify(it.path);
      if (!groups.has(k)) groups.set(k, { path: it.path, issues: [] });
      groups.get(k).issues.push(it.issue);
    }
    for (const { path, issues } of groups.values()) n = setAtPath(n, path, applyFixes(getAtPath(n, path), issues));
    onChange(n);
  };

  return (
    <div className="mt-4 p-5 rounded-xl bg-muted/50 border border-border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {shown.length ? (
            <>
              맞춤법을 확인할 곳 <b className="text-primary">{shown.length}</b>곳
            </>
          ) : (
            "맞춤법을 고칠 곳이 없어요. 👍"
          )}
        </p>
        {shown.length > 0 && (
          <button type="button" className={`${btn} bg-primary text-primary-foreground hover:opacity-90`} onClick={fixAllShown}>
            보이는 것 모두 고치기
          </button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {shown.slice(0, 200).map((it) => {
            const s = snippet(it.text, it.issue);
            return (
              <li key={key(it)} className="p-3 rounded-lg bg-background border border-border">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-medium text-primary">{it.where}</span>
                  <div className="flex gap-1.5">
                    <button type="button" className={`${btn} bg-primary/10 text-primary hover:bg-primary/20`} onClick={() => fixOne(it)}>
                      고치기
                    </button>
                    <button
                      type="button"
                      className={`${btn} bg-muted text-muted-foreground hover:text-foreground`}
                      onClick={() => setIgnored(new Set([...ignored, key(it)]))}
                    >
                      그대로 두기
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed break-all">
                  <span className="text-muted-foreground">{s.pre}</span>
                  <Highlighted text={it.issue.original} issues={[{ ...it.issue, start: 0, end: it.issue.original.length }]} showFix />
                  <span className="text-muted-foreground">{s.post}</span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">{it.issue.message}</p>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > 200 && <p className="text-xs text-muted-foreground">앞의 200곳만 보여요. 고치면 다음 곳이 이어서 보여요.</p>}
      <p className="text-[11px] text-muted-foreground">
        이 사이트에 연재된 글만 고쳐져요. 집필실에서 ‘업데이트’로 다시 가져오면 집필실 원고 내용으로 돌아가니, 집필실 원고도 같이 고쳐 두세요.
      </p>
    </div>
  );
}
