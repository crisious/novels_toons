"use client";
// MD 원고 변환 결과: 무엇을 어떻게 고쳤는지 보여 주고, 집필실 JSON 받기·집필실로 보내기·연재하기를 고른다
import Link from "next/link";
import { useState } from "react";
import { reportLines } from "@/lib/markdown";
import { novelHref } from "@/lib/store";

const btn = "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition disabled:opacity-40";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const btnMuted = `${btn} bg-background border border-border text-muted-foreground hover:text-foreground`;

export const SAMPLE_MD = `---
title: 달빛 우편배달부
장르: [판타지, 로맨스]
19금: 아니오
---

# 달빛 우편배달부

밤마다 편지를 나르는 소녀 하린의 이야기.
첫 회차 제목 앞까지 쓴 글은 작품 소개가 돼요.

## 1화. 첫 배달

밤이 깊었다. 하린은 낡은 가방을 메고
골목으로 나섰다.

"오늘도 가는 거야?" 도윤이 물었다.

'응.' 하린은 속으로만 대답했다...

* * *

장면이 바뀌면 * * * 나 --- 한 줄을 써요.

<!-- 이렇게 쓴 메모는 독자에게 보이지 않아요 -->

작가의 말
이 줄 아래는 회차 끝의 '작가의 말'로 들어가요.

## 2화. 주소 없는 봉투

두 번째 밤이 찾아왔다.
`;

function downloadJSON(novel) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(novel, null, 2)], { type: "application/json" }));
  a.download = `${novel.title.replace(/[\\/:*?"<>|]/g, "_")}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function Preview({ novel }) {
  const eps = novel.episodes.filter((e) => e.kind !== "Group");
  const [open, setOpen] = useState(eps[0]?.id);
  const ep = eps.find((e) => e.id === open);
  return (
    <div className="mt-3 grid gap-3 md:grid-cols-[200px_1fr]">
      <ol className="max-h-64 overflow-y-auto rounded-lg border border-border bg-card text-xs">
        {novel.episodes.map((e, i) =>
          e.kind === "Group" ? (
            <li key={e.id} className="px-3 py-1.5 font-bold text-muted-foreground">
              {e.title}
            </li>
          ) : (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setOpen(e.id)}
                className={`w-full truncate px-3 py-1.5 text-left ${open === e.id ? "bg-primary/10 font-bold" : "hover:bg-muted"}`}
              >
                {eps.indexOf(e) + 1}화 {e.title}
              </button>
            </li>
          ),
        )}
      </ol>
      {ep && (
        <div className="max-h-64 overflow-y-auto rounded-lg border border-border bg-card p-4 font-serif text-sm leading-7" data-testid="md-preview">
          {ep.blocks.map((b) =>
            b.kind === "Divider" ? (
              <p key={b.id} className="my-2 text-center text-muted-foreground">
                * * *
              </p>
            ) : b.kind === "Comment" ? (
              <p key={b.id} className="my-2 rounded bg-muted px-2 font-sans text-xs text-muted-foreground">
                숨김 메모 · {b.text}
              </p>
            ) : (
              <p key={b.id} className="mb-3">
                {b.text}
              </p>
            ),
          )}
          {ep.author_comment && <p className="mt-4 border-t border-border pt-3 font-sans text-xs text-muted-foreground">작가의 말 · {ep.author_comment}</p>}
        </div>
      )}
    </div>
  );
}

export default function MdImportReport({ items, published, onPublish, onSendToWriter, onClose }) {
  const [preview, setPreview] = useState(null);
  return (
    <div className="mt-5 space-y-3" data-testid="md-report">
      <p className="text-sm font-bold">MD 원고 변환 결과</p>
      {items.map((c) => {
        const site = published.find((n) => n.id === c.publishedId) || published.find((n) => n.draftId === c.novel.id);
        const lines = reportLines(c.report);
        return (
          <div key={c.key} className="rounded-xl border border-border bg-muted/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold">
                  {c.novel.title} <span className="text-xs font-normal text-muted-foreground">← {c.fileName}</span>
                </p>
                {lines.map((l) => (
                  <p key={l} className="mt-0.5 text-xs text-muted-foreground">
                    {l}
                  </p>
                ))}
                {c.meta.genres?.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">장르 {c.meta.genres.join(", ")}</p>}
                {c.report.warnings.map((w) => (
                  <p key={w} className="mt-0.5 text-xs text-amber-600">
                    ⚠ {w}
                  </p>
                ))}
                {site && (
                  <p className="mt-1 text-xs font-bold text-emerald-600">
                    {c.updated ? "연재를 업데이트했어요" : "연재 중이에요"} · {site.episodes.length}화
                  </p>
                )}
                {c.inWriter && <p className="mt-1 text-xs font-bold text-primary">집필실 서재에 들어갔어요</p>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={btnMuted} onClick={() => setPreview(preview === c.key ? null : c.key)}>
                  {preview === c.key ? "미리보기 닫기" : "미리보기"}
                </button>
                <button type="button" className={btnMuted} onClick={() => downloadJSON(c.novel)} title="집필실 ‘프로젝트 가져오기’로 열 수 있는 파일">
                  JSON 받기
                </button>
                <button type="button" className={btnMuted} onClick={() => onSendToWriter(c)} disabled={c.inWriter}>
                  집필실로 보내기
                </button>
                {site ? (
                  <Link href={novelHref(site)} className={btnPrimary}>
                    작품 보기
                  </Link>
                ) : (
                  <button type="button" className={btnPrimary} onClick={() => onPublish(c)}>
                    연재하기
                  </button>
                )}
                <button type="button" className={btnMuted} aria-label="변환 결과 닫기" onClick={() => onClose(c)}>
                  ✕
                </button>
              </div>
            </div>
            {preview === c.key && <Preview novel={c.novel} />}
          </div>
        );
      })}
      <details className="rounded-xl border border-border p-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-bold text-foreground">MD 원고는 이렇게 쓰면 돼요</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <code># 작품 제목</code>, 회차마다 <code>## 1화. 회차 제목</code>. 제목 기호 없이 <code>1화</code>, <code>프롤로그</code> 같은 줄만 있어도 나눠요.
          </li>
          <li>첫 회차 앞의 글은 작품 소개가 돼요. 맨 앞 <code>---</code> 사이에 title·장르·19금·완결을 적을 수도 있어요.</li>
          <li>
            장면 전환은 <code>* * *</code>나 <code>---</code>, 독자에게 숨길 메모는 <code>&lt;!-- 메모 --&gt;</code>, 회차 끝 <code>작가의 말</code> 줄 아래는 작가의 말이 돼요.
          </li>
          <li>문장 중간에서 끊긴 줄은 이어 붙이고, 곧은 따옴표는 “ ” ‘ ’로, ...는 …로 바꾸고, 굵게·기울임 기호는 지워요. 연재할 때 맞춤법도 고쳐요.</li>
          <li>같은 제목의 원고를 고쳐 다시 올리면 새 작품이 아니라 기존 연재가 업데이트돼요.</li>
        </ul>
      </details>
    </div>
  );
}
