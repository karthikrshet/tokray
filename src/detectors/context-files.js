// Always-loaded instruction files (CLAUDE.md, AGENTS.md, …) are sent on every single call.
// A bloated one is a tax on the whole project.
import path from 'node:path';
import { readText, homeDir } from '../lib/fsutil.js';
import { estimateTokens } from '../lib/tokens.js';
import { priceFor } from '../lib/pricing.js';
import { severity, sessionRef } from './util.js';

export const id = 'context-files';
export const title = 'Bloated instruction files';
export const description = 'Instruction files loaded on every call that are bigger than the budget.';

export const FILES_BY_AGENT = {
  'claude-code': {
    project: ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md'],
    user: () => [path.join(homeDir(), '.claude', 'CLAUDE.md')],
  },
  codex: {
    project: ['AGENTS.md'],
    user: () => [path.join(process.env.CODEX_HOME || path.join(homeDir(), '.codex'), 'AGENTS.md')],
  },
  'gemini-cli': {
    project: ['GEMINI.md'],
    user: () => [path.join(homeDir(), '.gemini', 'GEMINI.md')],
  },
  opencode: {
    project: ['AGENTS.md'],
    user: () => [path.join(homeDir(), '.config', 'opencode', 'AGENTS.md')],
  },
};

/** Measure the always-loaded files for one agent in one project directory. */
export function measureContextFiles(agent, cwd) {
  const spec = FILES_BY_AGENT[agent];
  if (!spec) return [];
  const out = [];
  const candidates = [...(cwd ? spec.project.map((f) => path.join(cwd, f)) : []), ...spec.user()];
  for (const file of candidates) {
    const text = readText(file);
    if (text == null) continue;
    out.push({ file, tokens: estimateTokens(text), lines: text.split('\n').length });
  }
  return out;
}

export function detect(sessions, ctx) {
  const budget = ctx.thresholds.contextBudgetTokens;
  const groups = new Map();
  for (const s of sessions) {
    if (!s.cwd || !FILES_BY_AGENT[s.agent]) continue;
    const key = `${s.agent}\u0000${s.cwd}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const findings = [];
  for (const list of groups.values()) {
    const first = list[0];
    const files = measureContextFiles(first.agent, first.cwd);
    const total = files.reduce((t, f) => t + f.tokens, 0);
    if (total <= budget) continue;
    const excess = total - budget;
    let usd = 0;
    let calls = 0;
    for (const s of list) {
      for (const c of s.calls) {
        if (c.sidechain) continue;
        const [, , , pr] = priceFor(c.model);
        usd += (excess * pr) / 1e6;
        calls++;
      }
    }
    findings.push({
      detector: id,
      severity: severity(usd),
      title: `Instruction files load ${total.toLocaleString('en-US')} tokens on every call`,
      wastedUsd: usd,
      wastedTokens: excess * calls,
      session: { ...sessionRef(first), id: `${list.length} session(s)` },
      evidence: files.map((f) => `${f.file.startsWith(first.cwd) ? path.relative(first.cwd, f.file) : f.file} — ${f.tokens.toLocaleString('en-US')} tokens, ${f.lines} lines`),
      fix: `Keep always-loaded instructions under ~${budget.toLocaleString('en-US')} tokens. Move rarely needed detail (long examples, API docs, history) into separate docs or skills the agent opens on demand.`,
      meta: { total, budget, calls, files },
    });
  }
  return findings;
}
