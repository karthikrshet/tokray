// Finds transcripts on this machine and turns them into normalized sessions.
import path from 'node:path';
import { walk, homeDir, mtime, exists } from '../lib/fsutil.js';
import { parseClaudeFile } from './claude.js';
import { parseCodexFile } from './codex.js';

export const SOURCES = {
  'claude-code': {
    label: 'Claude Code',
    dir: (opts) => opts.claudeDir || process.env.TOKRAY_CLAUDE_DIR || path.join(homeDir(), '.claude', 'projects'),
    match: (p) => p.endsWith('.jsonl'),
    parse: parseClaudeFile,
  },
  codex: {
    label: 'Codex CLI',
    dir: (opts) => opts.codexDir || process.env.TOKRAY_CODEX_DIR || path.join(process.env.CODEX_HOME || path.join(homeDir(), '.codex'), 'sessions'),
    match: (p) => /rollout-.*\.jsonl$/.test(path.basename(p)) || p.endsWith('.jsonl'),
    parse: parseCodexFile,
  },
};

export const AGENT_ALIASES = { claude: 'claude-code', 'claude-code': 'claude-code', cc: 'claude-code', codex: 'codex' };

/**
 * Load sessions.
 * @param {{since?: number, agent?: string, project?: string, claudeDir?: string, codexDir?: string}} opts
 * @returns {{sessions: object[], scanned: {agent: string, dir: string, found: boolean, files: number}[]}}
 */
export function loadSessions(opts = {}) {
  const since = opts.since || 0;
  const wanted = opts.agent ? AGENT_ALIASES[String(opts.agent).toLowerCase()] : null;
  if (opts.agent && !wanted) throw new Error(`Unknown agent "${opts.agent}". Use: claude, codex.`);
  const sessions = [];
  const scanned = [];
  for (const [agent, src] of Object.entries(SOURCES)) {
    if (wanted && wanted !== agent) continue;
    const dir = src.dir(opts);
    const files = walk(dir, src.match).filter((f) => mtime(f) >= since);
    scanned.push({ agent, label: src.label, dir, found: exists(dir), files: files.length });
    for (const f of files) {
      const s = src.parse(f);
      if (!s.calls.length) continue;
      if (s.end && s.end < since) continue;
      if (opts.project && !matchesProject(s, opts.project)) continue;
      sessions.push(s);
    }
  }
  sessions.sort((a, b) => a.start - b.start);
  return { sessions, scanned };
}

function matchesProject(s, q) {
  const needle = String(q).toLowerCase();
  return s.project.toLowerCase().includes(needle) || s.cwd.toLowerCase().includes(needle);
}
