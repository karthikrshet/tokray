// Live Claude Code status line: `tokray statusline` reads the JSON Claude Code pipes to status-line
// commands, X-rays the current session's transcript and prints one short line, e.g.
//   🩻 $1.24 · ctx 84k · cache 91% · ⚠ 2 leaks $0.31 · cache miss: idle 9 min
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseClaudeFile } from './parsers/claude.js';
import { runDetectors } from './detectors/index.js';
import { explain, ttlBefore } from './detectors/cache-breaks.js';
import { costOf } from './lib/pricing.js';
import { tokens } from './lib/format.js';
import { readText, homeDir } from './lib/fsutil.js';

const ORANGE = (s, color) => (color ? `\x1b[38;5;208m${s}\x1b[0m` : s);
const DIM = (s, color) => (color ? `\x1b[2m${s}\x1b[0m` : s);

/** Build the status line text for one Claude Code status-line payload. */
export function statusLine(payload, { color = false, money = (usd) => `$${usd.toFixed(2)}` } = {}) {
  const file = payload?.transcript_path;
  if (!file || readText(file) == null) return '🩻 tokray: waiting for the first response';
  const s = parseClaudeFile(file);
  if (!s.calls.length) return '🩻 tokray: waiting for the first response';
  if (!s.cwd) s.cwd = payload.workspace?.current_dir || payload.cwd || '';

  const spent = s.calls.reduce((t, c) => t + costOf(c, c.model), 0);
  const main = s.calls.filter((c) => !c.sidechain);
  const last = main[main.length - 1] || s.calls[s.calls.length - 1];
  const context = last.input + last.cacheRead + last.cacheWrite;
  const reads = s.calls.reduce((t, c) => t + c.cacheRead, 0);
  const all = s.calls.reduce((t, c) => t + c.cacheRead + c.cacheWrite + c.input, 0);
  const hit = all ? reads / all : 0;

  const findings = runDetectors([s], { only: ['repeated-reads', 'retry-loops', 'oversized-output', 'cache-breaks'] });
  const waste = findings.reduce((t, f) => t + f.wastedUsd, 0);

  const parts = [`🩻 ${money(spent)}`, `ctx ${tokens(context)}`, `cache ${Math.round(hit * 100)}%`];
  if (findings.length) parts.push(ORANGE(`⚠ ${findings.length} leak${findings.length === 1 ? '' : 's'} ${money(waste)}`, color));
  const alert = latestAlert(s, main);
  if (alert) parts.push(ORANGE(alert, color));
  else if (!findings.length) parts.push(DIM('lean ✓', color));
  return parts.join(' · ');
}

/** The most useful thing to warn about right now, based on the latest calls only. */
function latestAlert(s, main) {
  if (main.length >= 2) {
    const prev = main[main.length - 2];
    const cur = main[main.length - 1];
    const prevContext = prev.cacheRead + prev.cacheWrite + prev.input;
    if (prevContext >= 2000 && (cur.cacheWrite || cur.input) >= 2000 && cur.cacheRead < 0.2 * prevContext && !s.compactions.includes(cur.i)) {
      const r = explain(s, prev, cur, ttlBefore(s, prev));
      return `cache miss: ${r.code === 'expired' ? r.note.split(',')[0] : r.code.replace('-', ' ')}`;
    }
  }
  const recent = s.tools.slice(-3);
  if (recent.length === 3 && recent.every((t) => t.isError)) return '3 failures in a row';
  const lastTool = s.tools[s.tools.length - 1];
  if (lastTool && lastTool.resultTokens >= 8000) return `big output ${tokens(lastTool.resultTokens)}`;
  return '';
}

/**
 * The status line runs all the time and without a question, so it must not fetch anything. It uses a
 * copy of tokray in the home folder. bash, zsh and PowerShell all know $HOME.
 */
export const STATUSLINE_COMMAND = 'node "$HOME/.tokray/cli/bin/tokray.js" statusline';

/** Up to 0.2.1, npx fetched a package that did not exist on npm. Anybody could have published one. */
const UNSAFE_COMMANDS = ['npx -y tokray statusline', 'npx tokray statusline'];

const PROGRAM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Copies this version of tokray to the place that STATUSLINE_COMMAND starts. */
export function copyProgram(target = path.join(homeDir(), '.tokray', 'cli')) {
  if (path.resolve(target) === path.resolve(PROGRAM)) return target;
  fs.rmSync(target, { recursive: true, force: true });
  for (const part of ['bin', 'src', 'package.json']) {
    fs.cpSync(path.join(PROGRAM, part), path.join(target, part), { recursive: true });
  }
  return target;
}

/** Add tokray as the Claude Code status line (project or user settings), with a backup. */
export function installStatusLine({ global = false, cwd = process.cwd(), force = false, command = STATUSLINE_COMMAND } = {}) {
  const file = global ? path.join(homeDir(), '.claude', 'settings.json') : path.join(cwd, '.claude', 'settings.json');
  const before = readText(file);
  let settings = {};
  if (before && before.trim()) {
    try {
      settings = JSON.parse(before);
    } catch (e) {
      return { ok: false, file, error: `not valid JSON (${e.message}); left untouched` };
    }
  }
  const existing = settings.statusLine?.command;
  if (existing && existing !== command && !UNSAFE_COMMANDS.includes(existing) && !force) return { ok: false, file, error: `a status line is already set ("${existing}"). Re-run with --force to replace it` };
  copyProgram();
  if (existing === command) return { ok: true, file, changed: false };
  settings.statusLine = { type: 'command', command, padding: 0 };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let backup = null;
  if (before != null) {
    backup = file + '.tokray-bak';
    fs.writeFileSync(backup, before);
  }
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  return { ok: true, file, changed: true, backup };
}
