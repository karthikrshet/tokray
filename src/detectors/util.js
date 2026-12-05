// Shared helpers for detectors.

export const DEFAULT_THRESHOLDS = {
  oversizedTokens: 8000, // a single tool result above this is "oversized"
  keepTokens: 2000, // what a well-scoped result would have cost
  retryMin: 3, // identical tool calls in a session before we call it a loop
  errorStreakMin: 3, // consecutive failing tool calls
  cacheMinTokens: 2000, // ignore cache rebuilds smaller than this
  cacheTtlSeconds: 300, // default prompt-cache TTL; 1h is detected per session from 1h cache writes
  contextBudgetTokens: 2500, // always-loaded instruction files above this cost on every call
  overkillMaxOutput: 3000, // premium-model sessions this small could use a cheaper model
  overkillMaxTools: 2,
  overkillMaxCalls: 6,
};

export function thresholds(overrides = {}) {
  return { ...DEFAULT_THRESHOLDS, ...overrides };
}

export function severity(usd) {
  if (usd >= 1) return 'high';
  if (usd >= 0.1) return 'medium';
  return 'low';
}

export function sessionRef(s) {
  return { id: s.id, agent: s.agent, project: s.project, cwd: s.cwd, start: s.start, file: s.file };
}

const INSTRUCTION_FILE = /(^|\/)(CLAUDE(\.local)?\.md|AGENTS\.md|GEMINI\.md|\.claude\/settings(\.local)?\.json|\.mcp\.json|\.cursorrules)$|(^|\/)\.claude\/(rules|agents|commands)\//;
export const isInstructionFile = (p) => INSTRUCTION_FILE.test(String(p || '').replace(/\\/g, '/'));

/** Paths that are generated/vendored: reading them in full is almost always waste. */
const GENERATED = /(^|\/)(node_modules|dist|build|out|\.next|\.nuxt|coverage|vendor|target|__pycache__|\.venv)(\/|$)|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock|go\.sum)$|\.min\.(js|css)$|\.map$/;
export const isGenerated = (p) => GENERATED.test(String(p || '').replace(/\\/g, '/'));

/** Forward slashes everywhere, so Windows transcripts compare like POSIX ones. */
export const slash = (p) => String(p || '').replace(/\\/g, '/');

/** Shorten an absolute path to be relative to the session cwd. */
export function shortPath(p, cwd) {
  const s = slash(p);
  const base = slash(cwd).replace(/\/+$/, '');
  if (base && s.startsWith(base + '/')) return s.slice(base.length + 1) || s;
  return s;
}

export function sum(xs, f = (x) => x) {
  let t = 0;
  for (const x of xs) t += f(x);
  return t;
}
