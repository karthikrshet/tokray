// Finds transcripts on this machine and turns them into normalized sessions.
import path from 'node:path';
import { walk, homeDir, mtime, exists } from '../lib/fsutil.js';
import { parseClaudeFile } from './claude.js';
import { parseCodexFile } from './codex.js';
import { parseGeminiFile } from './gemini.js';
import { listOpencodeSessions, parseOpencodeItem } from './opencode.js';
import { clipSession } from '../session.js';

/** Each source lists items ({path, mtime}) under its folder and parses one item into sessions. */
const fileSource = (match, parse) => ({
  list: (dir) => walk(dir, match).map((p) => ({ path: p, mtime: mtime(p) })),
  parse: (item) => [parse(item.path)],
});

export const SOURCES = {
  'claude-code': {
    label: 'Claude Code',
    dir: (opts) => opts.claudeDir || process.env.TOKRAY_CLAUDE_DIR || path.join(homeDir(), '.claude', 'projects'),
    ...fileSource((p) => p.endsWith('.jsonl'), parseClaudeFile),
  },
  codex: {
    label: 'Codex CLI',
    dir: (opts) => opts.codexDir || process.env.TOKRAY_CODEX_DIR || path.join(process.env.CODEX_HOME || path.join(homeDir(), '.codex'), 'sessions'),
    ...fileSource((p) => p.endsWith('.jsonl'), parseCodexFile),
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    beta: true,
    dir: (opts) => opts.geminiDir || process.env.TOKRAY_GEMINI_DIR || path.join(homeDir(), '.gemini', 'tmp'),
    ...fileSource((p) => /[\\/]chats[\\/][^\\/]+\.jsonl?$/.test(p), parseGeminiFile),
  },
  opencode: {
    label: 'OpenCode',
    beta: true,
    dir: (opts) =>
      opts.opencodeDir ||
      process.env.TOKRAY_OPENCODE_DIR ||
      process.env.OPENCODE_DATA_DIR ||
      path.join((!process.env.TOKRAY_HOME && process.env.XDG_DATA_HOME) || path.join(homeDir(), '.local', 'share'), 'opencode'),
    list: (dir) => listOpencodeSessions(dir),
    parse: (item) => parseOpencodeItem(item),
  },
};

export const AGENT_ALIASES = {
  claude: 'claude-code',
  'claude-code': 'claude-code',
  cc: 'claude-code',
  codex: 'codex',
  gemini: 'gemini-cli',
  'gemini-cli': 'gemini-cli',
  opencode: 'opencode',
};

/**
 * Load sessions.
 * @param {{since?: number, agent?: string, project?: string, claudeDir?: string, codexDir?: string, geminiDir?: string, opencodeDir?: string}} opts
 * @returns {{sessions: object[], scanned: {agent: string, label: string, dir: string, found: boolean, files: number}[]}}
 */
export function loadSessions(opts = {}) {
  const since = opts.since || 0;
  const wanted = opts.agent ? AGENT_ALIASES[String(opts.agent).toLowerCase()] : null;
  if (opts.agent && !wanted) throw new Error(`Unknown agent "${opts.agent}". Use: claude, codex, gemini, opencode.`);
  const sessions = [];
  const scanned = [];
  for (const [agent, src] of Object.entries(SOURCES)) {
    if (wanted && wanted !== agent) continue;
    const dir = src.dir(opts);
    const found = exists(dir);
    const items = found ? src.list(dir).filter((it) => it.mtime >= since) : [];
    scanned.push({ agent, label: src.label, dir, found, files: items.length, beta: Boolean(src.beta) });
    for (const it of items) {
      for (const parsed of src.parse(it)) {
        if (!parsed || !parsed.calls.length) continue;
        if (parsed.end && parsed.end < since) continue;
        // Only count calls inside the window (a session resumed today may have started months ago).
        const s = clipSession(parsed, since);
        if (!s || !s.calls.length) continue;
        if (opts.project && !matchesProject(s, opts.project)) continue;
        sessions.push(s);
      }
    }
  }
  sessions.sort((a, b) => a.start - b.start);
  return { sessions, scanned };
}

function matchesProject(s, q) {
  const needle = String(q).toLowerCase();
  return s.project.toLowerCase().includes(needle) || s.cwd.toLowerCase().includes(needle);
}
