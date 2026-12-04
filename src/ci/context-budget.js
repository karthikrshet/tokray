// `tokray ci`: measures the always-loaded agent instruction files in a repo and compares them with
// a base git ref. Fails the build when a change makes every agent call more expensive.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { walk, readText } from '../lib/fsutil.js';
import { estimateTokens } from '../lib/tokens.js';

export const INSTRUCTION_PATTERNS = [
  /^CLAUDE\.md$/,
  /^\.claude\/CLAUDE\.md$/,
  /^\.claude\/rules\/.+\.md$/,
  /^AGENTS\.md$/,
  /^GEMINI\.md$/,
  /^\.github\/copilot-instructions\.md$/,
  /^\.cursorrules$/,
  /^\.cursor\/rules\/.+\.mdc?$/,
  /^\.windsurfrules$/,
];

export const isTracked = (rel) => INSTRUCTION_PATTERNS.some((re) => re.test(rel));

/** Measure instruction files in a working tree. */
export function measureTree(root) {
  const files = walk(root, (p) => isTracked(toRel(root, p)));
  return Object.fromEntries(files.map((f) => [toRel(root, f), estimateTokens(readText(f, ''))]).sort());
}

/** Measure instruction files at a git ref (no checkout needed). */
export function measureRef(root, ref) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  let list;
  try {
    list = git('ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean);
  } catch (e) {
    throw new Error(`Cannot read git ref "${ref}". In CI, fetch it first (actions/checkout with fetch-depth: 0). ${firstLine(e.stderr)}`);
  }
  const out = {};
  for (const rel of list.filter(isTracked).sort()) out[rel] = estimateTokens(git('show', `${ref}:${rel}`));
  return out;
}

export function compare(base, head) {
  const names = [...new Set([...Object.keys(base), ...Object.keys(head)])].sort();
  const rows = names.map((file) => {
    const before = base[file] || 0;
    const after = head[file] || 0;
    return { file, before, after, delta: after - before, status: !(file in base) ? 'added' : !(file in head) ? 'removed' : after === before ? 'same' : 'changed' };
  });
  const before = rows.reduce((t, r) => t + r.before, 0);
  const after = rows.reduce((t, r) => t + r.after, 0);
  return { rows, before, after, delta: after - before, pct: before ? (after - before) / before : after ? 1 : 0 };
}

/**
 * Decide pass/fail. maxIncrease: "10%" or a token count like "500". budget: absolute cap.
 */
export function verdict(result, { maxIncrease = '10%', budget } = {}) {
  const reasons = [];
  const m = /^(\d+(?:\.\d+)?)(%?)$/.exec(String(maxIncrease));
  if (!m) throw new Error(`Invalid --max-increase "${maxIncrease}". Use a percentage like 10% or a token count like 500.`);
  const limit = Number(m[1]);
  if (m[2] === '%' ? result.before > 0 && result.pct * 100 > limit : result.delta > limit) {
    reasons.push(`always-loaded instructions grew by ${result.delta.toLocaleString('en-US')} tokens (${(result.pct * 100).toFixed(1)}%), over the ${maxIncrease} limit`);
  }
  if (budget !== undefined && budget !== true && result.after > Number(budget)) {
    reasons.push(`always-loaded instructions are ${result.after.toLocaleString('en-US')} tokens, over the ${Number(budget).toLocaleString('en-US')} token budget`);
  }
  return { pass: reasons.length === 0, reasons };
}

export function renderCiMarkdown(result, v, { callsPerDay = 200, usdPerMTokRead = 0.3 } = {}) {
  const sign = (n) => (n > 0 ? `+${n.toLocaleString('en-US')}` : n.toLocaleString('en-US'));
  const lines = ['## 🩻 tokray: agent context budget', ''];
  lines.push(v.pass ? '✅ Within budget.' : `❌ ${v.reasons.join('; ')}.`);
  lines.push('');
  lines.push('| File | Before | After | Δ tokens |');
  lines.push('|---|---:|---:|---:|');
  for (const r of result.rows.filter((r) => r.status !== 'same')) lines.push(`| \`${r.file}\` (${r.status}) | ${r.before.toLocaleString('en-US')} | ${r.after.toLocaleString('en-US')} | ${sign(r.delta)} |`);
  if (result.rows.every((r) => r.status === 'same')) lines.push('| _no instruction files changed_ | | | |');
  lines.push(`| **Total** | **${result.before.toLocaleString('en-US')}** | **${result.after.toLocaleString('en-US')}** | **${sign(result.delta)}** |`);
  lines.push('');
  const monthly = (result.delta * callsPerDay * 30 * usdPerMTokRead) / 1e6;
  if (result.delta !== 0) lines.push(`These files are sent on every agent call. At ~${callsPerDay} calls/day that is about **${monthly >= 0 ? '+' : '-'}$${Math.abs(monthly).toFixed(2)}/month** per developer in cache reads alone.`);
  return lines.join('\n') + '\n';
}

const toRel = (root, p) => path.relative(root, p).split(path.sep).join('/');
const firstLine = (s) => String(s || '').split('\n')[0];
