// OpenCode sessions (beta). Two storage layouts exist:
//   1. Files:  <data>/storage/message/<sessionID>/<msgID>.json + storage/part/<msgID>/<partID>.json
//   2. SQLite: <data>/opencode.db with session / message / part tables holding JSON `data`
// <data> is OPENCODE_DATA_DIR, $XDG_DATA_HOME/opencode, or ~/.local/share/opencode.
// SQLite is read with Node's built-in `node:sqlite` (Node 22.5+); on older Node it is skipped.
// Tokens: { input, output, reasoning, cache: { read, write } } where input excludes cached tokens.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readText, mtime, exists } from '../lib/fsutil.js';
import { estimateTokens } from '../lib/tokens.js';
import { newSession, classifyTool, projectLabel } from '../session.js';

export const AGENT = 'opencode';

const readJson = (p) => {
  try {
    return JSON.parse(readText(p, ''));
  } catch {
    return null;
  }
};
const listDir = (d) => {
  try {
    return fs.readdirSync(d);
  } catch {
    return [];
  }
};

/** Session items for the file layout: one per storage/message/<sessionID> folder. */
export function listOpencodeSessions(dataDir) {
  const items = [];
  const msgRoot = path.join(dataDir, 'storage', 'message');
  for (const sid of listDir(msgRoot)) {
    const dir = path.join(msgRoot, sid);
    const files = listDir(dir).filter((f) => f.endsWith('.json'));
    if (!files.length) continue;
    items.push({ kind: 'files', id: sid, dataDir, path: dir, mtime: Math.max(...files.map((f) => mtime(path.join(dir, f)))) });
  }
  const db = path.join(dataDir, 'opencode.db');
  if (exists(db)) items.push({ kind: 'sqlite', id: 'opencode.db', dataDir, path: db, mtime: mtime(db) });
  return items;
}

/** Parse one item from listOpencodeSessions. SQLite items can yield many sessions. */
export function parseOpencodeItem(item) {
  if (item.kind === 'sqlite') return parseOpencodeDb(item.path);
  const messages = listDir(item.path)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson(path.join(item.path, f)))
    .filter(Boolean);
  const partsFor = (mid) =>
    listDir(path.join(item.dataDir, 'storage', 'part', mid))
      .filter((f) => f.endsWith('.json'))
      .map((f) => readJson(path.join(item.dataDir, 'storage', 'part', mid, f)))
      .filter(Boolean);
  const info = findSessionInfo(item.dataDir, item.id);
  return [buildSession(item.id, item.path, messages, partsFor, info)];
}

function findSessionInfo(dataDir, sid) {
  const root = path.join(dataDir, 'storage', 'session');
  for (const proj of listDir(root)) {
    const info = readJson(path.join(root, proj, `${sid}.json`));
    if (info) return info;
  }
  return null;
}

export function buildSession(id, file, messages, partsFor, info) {
  const s = newSession({ agent: AGENT, id, file });
  s.cwd = info?.directory || '';
  const sorted = messages.filter((m) => m && typeof m === 'object').sort((a, b) => (a.time?.created || 0) - (b.time?.created || 0));
  for (const m of sorted) {
    const ts = Number(m.time?.created) || 0;
    if (ts) {
      if (!s.start || ts < s.start) s.start = ts;
      if (ts > s.end) s.end = ts;
    }
    if (!s.cwd && m.path?.cwd) s.cwd = m.path.cwd;
    if (m.role !== 'assistant' || !m.tokens) continue;
    const tk = m.tokens;
    const call = {
      i: s.calls.length,
      ts,
      model: m.modelID || m.model?.modelID || 'unknown',
      input: tk.input || 0,
      output: (tk.output || 0) + (tk.reasoning || 0),
      cacheWrite: tk.cache?.write || 0,
      cacheRead: tk.cache?.read || 0,
      sidechain: false,
    };
    s.calls.push(call);
    for (const p of partsFor(m.id)) {
      if (p?.type !== 'tool') continue;
      const st = p.state || {};
      const input = st.input && typeof st.input === 'object' ? st.input : {};
      s.tools.push({
        id: p.callID || p.id,
        name: p.tool || 'tool',
        ...classifyTool(p.tool, input),
        input,
        ts: Number(st.time?.start) || ts,
        callIndex: call.i,
        resultTokens: estimateTokens(st.output ?? st.error ?? ''),
        isError: st.status === 'error',
        sidechain: false,
      });
    }
  }
  if (info?.parentID) for (const c of s.calls) c.sidechain = true; // subagent session
  s.project = projectLabel(s.cwd, '');
  return s;
}

/** Read every session from an OpenCode SQLite database with node:sqlite, if this Node has it. */
export function parseOpencodeDb(file) {
  const sqlite = loadSqlite();
  if (!sqlite) return [];
  let db;
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true });
    const rows = (sql) => {
      try {
        return db.prepare(sql).all();
      } catch {
        return [];
      }
    };
    const json = (r) => {
      try {
        return { id: r.id, ...JSON.parse(r.data) };
      } catch {
        return null;
      }
    };
    const infos = new Map(rows('SELECT * FROM session').map((r) => [r.id, { directory: r.directory, parentID: r.parent_id || r.parentID, ...(safeParse(r.data) || {}) }]));
    const bySession = new Map();
    for (const r of rows('SELECT id, session_id, data FROM message')) {
      const m = json(r);
      if (!m) continue;
      if (!bySession.has(r.session_id)) bySession.set(r.session_id, []);
      bySession.get(r.session_id).push(m);
    }
    const parts = new Map();
    for (const r of rows('SELECT id, message_id, data FROM part')) {
      const p = json(r);
      if (!p) continue;
      if (!parts.has(r.message_id)) parts.set(r.message_id, []);
      parts.get(r.message_id).push(p);
    }
    return [...bySession.entries()].map(([sid, msgs]) => buildSession(sid, file, msgs, (mid) => parts.get(mid) || [], infos.get(sid)));
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {
      /* ignore */
    }
  }
}

function safeParse(t) {
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
}

function loadSqlite() {
  const emit = process.emitWarning;
  try {
    process.emitWarning = () => {}; // node:sqlite prints an ExperimentalWarning on some versions
    return createRequire(import.meta.url)('node:sqlite');
  } catch {
    return null;
  } finally {
    process.emitWarning = emit;
  }
}
