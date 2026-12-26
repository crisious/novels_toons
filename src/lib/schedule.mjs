// 예약 연재(publishAt) 가시성 판정 및 일정 계산 순수 헬퍼 (React 의존성 없음)

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const WEEK_MS = 7 * DAY_MS;

export const SCHEDULE_MODES = [
  { id: "immediate", label: "즉시 공개", intervalHours: 0 },
  { id: "daily", label: "24시간 간격 예약", intervalHours: 24 },
  { id: "weekly", label: "7일 간격 예약", intervalHours: 168 },
];

/**
 * 독자 화면에서 해당 회차가 현재 시각(now) 기준으로 공개되어 보이는지 판정한다.
 * publishAt이 미설정(null/undefined)이거나 0 이하이거나 now 이하이면 즉시 공개로 본다.
 */
export function isEpisodeVisible(ep, now = Date.now()) {
  if (!ep || typeof ep !== "object") return false;
  if (ep.publishAt == null || ep.publishAt === "") return true;
  const ts = Number(ep.publishAt);
  if (!Number.isFinite(ts) || ts <= 0) return true;
  return ts <= now;
}

/**
 * 미래 예약 상태(아직 독자에게 공개되지 않음)인지 판정한다.
 */
export function isEpisodeScheduled(ep, now = Date.now()) {
  if (!ep || typeof ep !== "object") return false;
  if (ep.publishAt == null || ep.publishAt === "") return false;
  const ts = Number(ep.publishAt);
  return Number.isFinite(ts) && ts > now;
}

/**
 * 작품에서 현재 시각 기준 독자에게 공개된 회차만 걸러낸다.
 */
export function visibleEpisodes(novel, now = Date.now()) {
  return (novel?.episodes || []).filter((ep) => isEpisodeVisible(ep, now));
}

/**
 * 다회차 또는 단회차 발행 시 회차별 publishAt(epoch ms | null) 배열을 계산한다.
 * - mode: "immediate" | "daily" | "weekly" (또는 intervalHours 직접 지정)
 * - count === 1이고 간격 > 0이면 해당 간격 뒤 미래 시각을 반환
 * - count > 1이고 firstImmediate !== false이면 1화는 즉시 공개(null), 이후 회차는 i * intervalMs 예약
 */
export function computeScheduledPublishTimes(
  count,
  { mode = "immediate", intervalHours, startAt = Date.now(), firstImmediate } = {},
) {
  const n = Math.max(0, Number(count) || 0);
  if (n === 0) return [];
  const modeHours =
    intervalHours != null
      ? Number(intervalHours)
      : mode === "daily"
        ? 24
        : mode === "weekly"
          ? 168
          : 0;
  if (!Number.isFinite(modeHours) || modeHours <= 0) {
    return Array.from({ length: n }, () => null);
  }
  const stepMs = modeHours * HOUR_MS;
  const immediateFirst = firstImmediate ?? n > 1;
  return Array.from({ length: n }, (_, i) => {
    if (immediateFirst && i === 0) return null;
    const mult = immediateFirst ? i : i + 1;
    return startAt + mult * stepMs;
  });
}

/**
 * 예약 공개 시각을 한국어 UI용 문자열로 포맷한다.
 */
export function formatPublishAt(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "즉시 공개";
  const d = new Date(n);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${d.getFullYear()}.${mm}.${dd} ${hh}:${mi}`;
}
