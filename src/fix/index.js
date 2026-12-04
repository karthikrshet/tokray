// `tokray fix`: turns findings into concrete changes. Dry run by default; --apply writes them.
// Only safe, reversible edits are automated (Claude Code permission deny rules, with a backup).
// Everything else is printed as a checklist.
import fs from 'node:fs';
import path from 'node:path';
import { readText, exists } from '../lib/fsutil.js';
import { shortPath } from '../detectors/util.js';

const GENERATED_DIR = /(^|\/)(node_modules|dist|build|out|\.next|\.nuxt|coverage|vendor|target|__pycache__|\.venv)(\/|$)/;

/** Claude Code deny rule for one generated path, relative to the project root. */
export function denyRuleFor(target, cwd) {
  if (!cwd || !String(target).startsWith(cwd)) return null;
  const rel = shortPath(target, cwd);
  if (!rel || rel.startsWith('..')) return null;
  const m = GENERATED_DIR.exec(rel);
  if (m) {
    const dir = rel.slice(0, m.index + m[0].length).replace(/\/$/, '');
    return `Read(./${dir}/**)`;
  }
  return `Read(./${rel})`;
}

export function planFixes(report, { project } = {}) {
  const auto = new Map(); // settings file → Set(rules)
  const manual = [];
  for (const f of report.findings) {
    if (project && !String(f.session.cwd || '').includes(project) && f.session.project !== project) continue;
    if (f.fixId === 'deny-read' && f.session.agent === 'claude-code') {
      const rule = denyRuleFor(f.meta.target, f.session.cwd);
      if (rule) {
        const file = path.join(f.session.cwd, '.claude', 'settings.json');
        if (!auto.has(file)) auto.set(file, { file, cwd: f.session.cwd, rules: new Set(), usd: 0 });
        const a = auto.get(file);
        a.rules.add(rule);
        a.usd += f.wastedUsd;
        continue;
      }
    }
    manual.push({ title: f.title, fix: f.fix, usd: f.wastedUsd, project: f.session.project });
  }
  // Collapse identical advice so the checklist stays short.
  const seen = new Map();
  for (const m of manual) {
    const k = m.fix;
    if (!seen.has(k)) seen.set(k, { ...m, count: 0, usd: 0 });
    const s = seen.get(k);
    s.count++;
    s.usd += m.usd;
  }
  return {
    auto: [...auto.values()].map((a) => ({ ...a, rules: [...a.rules] })),
    manual: [...seen.values()].sort((a, b) => b.usd - a.usd),
  };
}

/** Merge deny rules into a Claude Code settings file. Returns what changed. */
export function applyDenyRules(file, rules) {
  let settings = {};
  const before = readText(file);
  if (before != null && before.trim()) {
    try {
      settings = JSON.parse(before);
    } catch (e) {
      return { file, ok: false, error: `not valid JSON (${e.message}); left untouched` };
    }
  }
  settings.permissions = settings.permissions || {};
  const deny = Array.isArray(settings.permissions.deny) ? settings.permissions.deny : [];
  const added = rules.filter((r) => !deny.includes(r));
  if (!added.length) return { file, ok: true, added: [], backup: null };
  settings.permissions.deny = [...deny, ...added];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let backup = null;
  if (exists(file)) {
    backup = file + '.tokray-bak';
    fs.copyFileSync(file, backup);
  }
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  return { file, ok: true, added, backup };
}
