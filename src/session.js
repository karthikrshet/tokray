// The normalized session model every parser produces and every detector consumes.
//
// Session {
//   agent: 'claude-code' | 'codex', id, file, project, cwd, start, end (epoch ms),
//   calls: Call[],        // one per billed model response, in order
//   tools: Tool[],        // one per tool invocation, in order
//   compactions: number[] // call indices right after a context compaction
//   badLines: number      // corrupt JSONL lines skipped
// }
// Call { i, ts, model, input, output, cacheWrite, cacheRead, sidechain }
// Tool { id, name, kind, target, input, ts, callIndex, resultTokens, isError, sidechain }
import path from 'node:path';

export function newSession(fields) {
  return {
    agent: 'unknown',
    id: '',
    file: '',
    project: '',
    cwd: '',
    start: 0,
    end: 0,
    calls: [],
    tools: [],
    compactions: [],
    badLines: 0,
    ...fields,
  };
}

const READ_TOOLS = new Set(['read', 'notebookread', 'view', 'read_file', 'open_file']);
const EDIT_TOOLS = new Set(['edit', 'multiedit', 'write', 'notebookedit', 'apply_patch', 'str_replace_editor', 'write_file', 'replace', 'patch']);
const SEARCH_TOOLS = new Set(['grep', 'glob', 'ls', 'list', 'search', 'find', 'list_dir', 'list_directory', 'search_file_content', 'codesearch']);
const SHELL_TOOLS = new Set(['bash', 'shell', 'exec_command', 'local_shell', 'run_terminal_cmd', 'run_shell_command']);
const WEB_TOOLS = new Set(['webfetch', 'websearch', 'web_search', 'fetch', 'web_fetch', 'google_web_search']);

/** Classify a tool call and pull out what it touched (file path, command, URL). */
export function classifyTool(name, input) {
  const n = String(name || '').toLowerCase();
  const inp = input && typeof input === 'object' ? input : {};
  if (READ_TOOLS.has(n)) return { kind: 'read', target: normPath(filePathOf(inp)) };
  if (EDIT_TOOLS.has(n)) return { kind: 'edit', target: normPath(filePathOf(inp) || patchTarget(inp)) };
  if (SEARCH_TOOLS.has(n)) return { kind: 'search', target: String(inp.pattern || inp.query || inp.path || '') };
  if (WEB_TOOLS.has(n)) return { kind: 'web', target: String(inp.url || inp.query || '') };
  if (SHELL_TOOLS.has(n)) {
    const cmd = shellCommand(inp);
    const read = shellReadTarget(cmd);
    if (read) return { kind: 'read', target: normPath(read), via: 'shell' };
    return { kind: 'shell', target: cmd };
  }
  if (n === 'task' || n === 'agent') return { kind: 'agent', target: String(inp.description || inp.subagent_type || '') };
  if (n.startsWith('mcp__')) return { kind: 'mcp', target: n };
  return { kind: 'other', target: '' };
}

export function shellCommand(inp) {
  const c = inp.command ?? inp.cmd ?? '';
  if (Array.isArray(c)) {
    // Codex wraps commands as ["bash", "-lc", "<script>"]
    if (c.length >= 3 && /sh$/.test(c[0]) && c[1].startsWith('-')) return String(c.slice(2).join(' '));
    return c.join(' ');
  }
  return String(c);
}

/** If a shell command just prints one file (cat/sed -n/head/tail/nl), return that file. */
export function shellReadTarget(cmd) {
  const s = String(cmd || '').trim();
  if (/[|;&><]/.test(s.replace(/2>&1|2>\/dev\/null/g, ''))) return null;
  const m =
    /^(?:cat|nl -ba|nl|bat|less|more)\s+(?:-[a-zA-Z]+\s+)*(['"]?)([^\s'"]+)\1\s*$/.exec(s) ||
    /^(?:head|tail)\s+(?:-n\s*\d+\s+|-\d+\s+|-c\s*\d+\s+)*(['"]?)([^\s'"]+)\1\s*$/.exec(s) ||
    /^sed\s+-n\s+(['"])[^'"]*\1\s+(['"]?)([^\s'"]+)\2\s*$/.exec(s);
  if (!m) return null;
  return m[3] ?? m[2];
}

/** The file path argument, whatever the agent calls it. */
function filePathOf(inp) {
  return inp.file_path || inp.filePath || inp.absolute_path || inp.path || inp.notebook_path || '';
}

function patchTarget(inp) {
  const p = String(inp.input || inp.patch || '');
  const m = /\*\*\* (?:Update|Add) File: (.+)/.exec(p);
  return m ? m[1].trim() : '';
}

function normPath(p) {
  if (!p) return '';
  return String(p).replace(/\\/g, '/');
}

/** Human-friendly project label from a cwd or a Claude Code project folder name. */
export function projectLabel(cwd, fallback = '') {
  if (cwd) return path.basename(String(cwd).replace(/[\\/]+$/, '')) || cwd;
  // Claude Code encodes /home/me/app as -home-me-app
  const f = String(fallback);
  const parts = f.split('-').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : f || 'unknown';
}

export function totals(session) {
  const t = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, calls: session.calls.length };
  for (const c of session.calls) {
    t.input += c.input;
    t.output += c.output;
    t.cacheWrite += c.cacheWrite;
    t.cacheRead += c.cacheRead;
  }
  return t;
}

/** How many later calls (until the next compaction) will re-send context added at callIndex. */
export function callsCarrying(session, callIndex) {
  const n = session.calls.length;
  if (callIndex < 0 || callIndex >= n) return 0;
  const nextCompaction = session.compactions.find((ci) => ci > callIndex);
  const stop = nextCompaction === undefined ? n : nextCompaction;
  return Math.max(0, stop - callIndex - 1);
}

export function modelAt(session, callIndex) {
  const c = session.calls[Math.min(Math.max(0, callIndex), session.calls.length - 1)];
  return c ? c.model : 'unknown';
}

/**
 * Drop calls (and the tools they issued) that happened before `since`, so a long-running or resumed
 * session only contributes what it did inside the time window. Calls without a timestamp are kept.
 * Returns the same object when nothing is cut, null when nothing is left.
 */
export function clipSession(session, since) {
  if (!since) return session;
  const first = session.calls.findIndex((c) => !c.ts || c.ts >= since);
  if (first === -1) return null;
  if (first === 0) return session;
  const calls = session.calls.slice(first).map((c) => ({ ...c, i: c.i - first }));
  const tools = session.tools.filter((t) => t.callIndex >= first).map((t) => ({ ...t, callIndex: t.callIndex - first }));
  const compactions = session.compactions.filter((ci) => ci >= first).map((ci) => ci - first);
  const start = calls.find((c) => c.ts)?.ts || since;
  return { ...session, calls, tools, compactions, start, clippedCalls: first };
}
