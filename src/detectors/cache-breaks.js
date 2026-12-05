// Cache doctor: finds calls where the prompt cache was thrown away and the whole context was
// re-written at full price, and explains why.
import { priceFor, cacheWrite1hPrice } from '../lib/pricing.js';
import { severity, sessionRef, isInstructionFile, shortPath } from './util.js';

export const id = 'cache-breaks';
export const title = 'Prompt-cache misses';
export const description = 'Calls that rebuilt the whole context instead of reading it from the prompt cache.';

export const REASONS = {
  expired: {
    label: 'cache expired after an idle gap',
    fix: 'The prompt cache expired during the break (5 minutes by default, 1 hour when Claude Code uses the extended cache). Before a longer break, run /compact (or /clear and start fresh) so the next call rebuilds a small context instead of the whole session.',
  },
  'instructions-edited': {
    label: 'instructions file edited mid-session',
    fix: 'Editing CLAUDE.md / AGENTS.md / settings changes the start of the prompt and invalidates the cache. Batch instruction edits and make them at the start of a session.',
  },
  'model-switch': {
    label: 'model switched mid-session',
    fix: 'Each model has its own cache. Pick the model at the start of the session instead of switching back and forth.',
  },
  'prefix-changed': {
    label: 'prompt prefix changed',
    fix: 'Something early in the prompt changed: MCP servers toggled, tools added, or a timestamp/date in the system prompt or instructions. Keep those stable during a session.',
  },
};

export function detect(sessions, ctx) {
  const { cacheMinTokens, cacheTtlSeconds } = ctx.thresholds;
  const findings = [];
  for (const s of sessions) {
    const main = s.calls.filter((c) => !c.sidechain);
    const byReason = new Map();
    for (let k = 1; k < main.length; k++) {
      const prev = main[k - 1];
      const cur = main[k];
      if (s.compactions.some((ci) => ci > prev.i && ci <= cur.i)) continue; // expected rebuild
      const prevContext = prev.cacheRead + prev.cacheWrite + prev.input;
      const rebuilt = cur.cacheWrite || cur.input;
      if (prevContext < cacheMinTokens || rebuilt < cacheMinTokens) continue;
      if (cur.cacheRead >= 0.2 * prevContext) continue;
      const reason = explain(s, prev, cur, ttlBefore(s, prev, cacheTtlSeconds));
      const [pi, , pw, pr] = priceFor(cur.model);
      const writeRate = !cur.cacheWrite ? pi : cur.cacheWrite1h > cur.cacheWrite / 2 ? cacheWrite1hPrice(cur.model) : pw;
      const usd = (Math.min(rebuilt, prevContext) * (writeRate - pr)) / 1e6;
      const r = byReason.get(reason.code) || { breaks: [], usd: 0, tokens: 0 };
      r.breaks.push({ call: cur.i + 1, tokens: rebuilt, note: reason.note });
      r.usd += Math.max(0, usd);
      r.tokens += rebuilt;
      byReason.set(reason.code, r);
    }
    for (const [code, r] of byReason) {
      findings.push({
        detector: id,
        severity: severity(r.usd),
        title: `${r.breaks.length} cache miss${r.breaks.length > 1 ? 'es' : ''}: ${REASONS[code].label}`,
        wastedUsd: r.usd,
        wastedTokens: r.tokens,
        session: sessionRef(s),
        evidence: r.breaks.map((b) => `call #${b.call} re-wrote ${b.tokens.toLocaleString('en-US')} tokens${b.note ? ` (${b.note})` : ''}`),
        fix: REASONS[code].fix,
        meta: { reason: code, count: r.breaks.length },
      });
    }
  }
  return findings;
}

/**
 * TTL of the cache the previous call was reading from: 1 hour if the most recent cache write at or
 * before `prev` went to the 1-hour cache (Claude Code logs ephemeral_1h_input_tokens), else default.
 */
export function ttlBefore(s, prev, defaultSeconds = 300) {
  for (let k = prev.i; k >= 0; k--) {
    const c = s.calls[k];
    if (!c || c.sidechain !== prev.sidechain || !c.cacheWrite) continue;
    return c.cacheWrite1h > 0 ? 3600 : defaultSeconds;
  }
  return defaultSeconds;
}

export function explain(s, prev, cur, ttlSeconds = 300) {
  if (prev.model !== cur.model) return { code: 'model-switch', note: `${prev.model} → ${cur.model}` };
  const edited = s.tools.find((t) => t.kind === 'edit' && t.callIndex >= prev.i && t.callIndex < cur.i && isInstructionFile(t.target));
  if (edited) return { code: 'instructions-edited', note: shortPath(edited.target, s.cwd) };
  const gap = prev.ts && cur.ts ? (cur.ts - prev.ts) / 1000 : 0;
  if (gap > ttlSeconds) return { code: 'expired', note: `idle ${Math.round(gap / 60)} min, ${ttlSeconds >= 3600 ? '1h' : '5m'} cache` };
  return { code: 'prefix-changed', note: '' };
}
