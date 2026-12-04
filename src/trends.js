// Week-by-week trend and before/after savings. Both are computed straight from transcripts, so they
// need no history database: re-running tokray always gives the same answer.
import { analyze } from './analyze.js';

const DAY = 86400e3;

/** Monday 00:00 UTC of the week containing ms. */
export function weekStart(ms) {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY;
}

function summarize(sessions, opts) {
  const r = analyze(sessions, opts);
  return { sessions: sessions.length, usd: r.totals.usd, wasteUsd: r.waste.usd, pct: r.waste.pct, grade: r.waste.grade, calls: r.totals.calls };
}

/** One row per calendar week (UTC, Monday start) that has sessions, oldest first. */
export function weeklyTrend(sessions, opts = {}) {
  const buckets = new Map();
  for (const s of sessions) {
    if (!s.start) continue;
    const w = weekStart(s.start);
    if (!buckets.has(w)) buckets.set(w, []);
    buckets.get(w).push(s);
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([week, list]) => ({ week, ...summarize(list, opts) }));
}

/**
 * Compare waste before and after a mark (e.g. `tokray fix --apply`).
 * savedUsd = (wastePct before − wastePct after) × spend after: what the old habits would have cost.
 * Returns null unless there are sessions on both sides.
 */
export function savingsSince(sessions, mark, opts = {}) {
  if (!mark) return null;
  const relevant = mark.project ? sessions.filter((s) => !s.cwd || String(s.cwd).startsWith(mark.project)) : sessions;
  const before = relevant.filter((s) => s.start && s.start < mark.at);
  const after = relevant.filter((s) => s.start && s.start >= mark.at);
  if (!before.length || !after.length) return { mark, ready: false, before: before.length, after: after.length };
  const b = summarize(before, opts);
  const a = summarize(after, opts);
  const savedUsd = Math.max(0, (b.pct - a.pct) * a.usd);
  return { mark, ready: true, before: b, after: a, savedUsd, improved: a.pct < b.pct };
}
