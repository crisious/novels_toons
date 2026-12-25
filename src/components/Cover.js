import { COVER_PAIRS } from "@/lib/novels";
import { BASE_PATH } from "@/lib/base";

// 표지 그림 주소: 직접 올린 그림(coverImage) > 미리 만든 그림(cover) > 없으면 그라데이션
export function coverSrc(novel) {
  if (novel.coverImage) return novel.coverImage;
  if (novel.cover) return `${BASE_PATH}${novel.cover}`;
  return null;
}

// 표지 그림 대신 쓰는 그라데이션 표지 (집필실 표지 색과 같은 8쌍)
export function coverColors(hue = 0) {
  return COVER_PAIRS[((hue % 8) + 8) % 8];
}

export default function Cover({ novel, className = "", showTitle = true, large = false }) {
  const [a, b] = coverColors(novel.hue);
  const src = coverSrc(novel);
  if (src) {
    return (
      <div className={`absolute inset-0 overflow-hidden bg-muted ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={novel.title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className={`absolute inset-0 overflow-hidden ${className}`}
      style={{ background: `linear-gradient(160deg, ${a} 0%, ${b} 100%)`, filter: "saturate(0.5)" }}
    >
      <div
        className="absolute -right-1/4 -top-1/4 h-3/4 w-3/4 rounded-full opacity-15"
        style={{ background: `radial-gradient(circle, #ffffff 0%, transparent 70%)` }}
      />
      <div
        className="absolute -bottom-1/4 -left-1/4 h-2/3 w-2/3 rounded-full opacity-40"
        style={{ background: `radial-gradient(circle, ${b} 0%, transparent 70%)` }}
      />
      <div className="absolute inset-0 bg-black/15" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/20 to-transparent" />
      {showTitle && (
        <div
          className={`absolute inset-x-0 top-0 px-[8%] pt-[12%] text-center font-serif font-bold leading-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] break-keep ${
            large ? "text-5xl" : "text-[clamp(14px,1.6vw,22px)]"
          }`}
        >
          {novel.title}
        </div>
      )}
      {showTitle && (
        <div className="absolute inset-x-0 bottom-[6%] text-center text-[10px] tracking-[0.2em] text-white/70 uppercase">
          {novel.author}
        </div>
      )}
    </div>
  );
}

export function KindBadge({ kind }) {
  const cls =
    kind === "웹툰"
      ? "bg-[#10b98126] text-[#059669] dark:text-emerald-300"
      : "bg-[#0ea5e926] text-[#0369a1] dark:text-sky-300";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm ${cls}`}>
      {kind}
    </span>
  );
}

export function TypeBadges({ novel }) {
  return (
    <div className="flex flex-wrap gap-1">
      <KindBadge kind={novel.kind} />
      {novel.completed && (
        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
          완결
        </span>
      )}
      {novel.adult && (
        <span className="rounded bg-primary/10 px-1.5 py-px text-[10px] font-medium leading-none tracking-[-0.01em] text-primary inline-flex items-center">
          19금
        </span>
      )}
      {novel.source === "writer" && (
        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm bg-primary/15 text-primary">
          집필실
        </span>
      )}
    </div>
  );
}
