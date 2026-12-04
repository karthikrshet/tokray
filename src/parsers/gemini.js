// Gemini CLI sessions: ~/.gemini/tmp/<project-hash>/chats/session-*.json (beta).
//
// A session is one JSON document { sessionId, startTime, messages: [...] }. Newer builds may write
// JSONL where each line carries a `$set.messages` snapshot (latest wins); older ones a bare array.
// Usage lives on `type: "gemini"` messages as tokens { input, output, cached, thoughts, tool, total },
// where `cached` is a subset of `input` and thinking tokens are billed as output.
import path from 'node:path';
import { readText } from '../lib/fsutil.js';
import { estimateTokens } from '../lib/tokens.js';
import { newSession, classifyTool } from '../session.js';

export const AGENT = 'gemini-cli';

export function readGeminiMessages(text) {
  const t = String(text || '').trim();
  if (!t) return { meta: {}, messages: [], bad: 0 };
  try {
    const doc = JSON.parse(t);
    if (Array.isArray(doc)) return { meta: {}, messages: doc, bad: 0 };
    if (doc && Array.isArray(doc.messages)) return { meta: doc, messages: doc.messages, bad: 0 };
  } catch {
    /* fall through to JSONL */
  }
  let meta = {};
  let messages = [];
  let bad = 0;
  for (const line of t.split('\n')) {
    if (!line.trim()) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      bad++;
      continue;
    }
    if (Array.isArray(o?.$set?.messages)) messages = o.$set.messages;
    else if (Array.isArray(o?.messages)) messages = o.messages;
    else if (o && o.type && (o.content !== undefined || o.tokens)) messages.push(o);
    if (o?.sessionId || o?.$set?.sessionId) meta = { ...meta, sessionId: o.sessionId || o.$set.sessionId, startTime: o.startTime || o.$set?.startTime };
  }
  return { meta, messages, bad };
}

export function parseGeminiFile(file) {
  const { meta, messages, bad } = readGeminiMessages(readText(file, ''));
  const s = newSession({ agent: AGENT, file, badLines: bad, id: meta.sessionId || path.basename(file).replace(/\.jsonl?$/, '') });
  // tmp/<project-hash>/chats/<file>: the hash is the only project hint in the file
  const hash = path.basename(path.dirname(path.dirname(file)));
  s.project = meta.projectHash ? String(meta.projectHash).slice(0, 8) : hash.slice(0, 12);
  if (meta.cwd || meta.projectRoot) s.cwd = meta.cwd || meta.projectRoot;
  for (const m of messages) {
    if (!m || typeof m !== 'object') continue;
    const ts = Date.parse(m.timestamp || '') || 0;
    if (ts) {
      if (!s.start || ts < s.start) s.start = ts;
      if (ts > s.end) s.end = ts;
    }
    if (m.type !== 'gemini' || !m.tokens) continue;
    const tk = m.tokens;
    const cached = tk.cached || 0;
    const call = {
      i: s.calls.length,
      ts,
      model: m.model || 'gemini',
      input: Math.max(0, (tk.input || 0) - cached),
      output: (tk.output || 0) + (tk.thoughts || 0),
      cacheWrite: 0,
      cacheRead: cached,
      sidechain: false,
    };
    s.calls.push(call);
    for (const tc of Array.isArray(m.toolCalls) ? m.toolCalls : []) {
      const input = tc.args && typeof tc.args === 'object' ? tc.args : {};
      s.tools.push({
        id: tc.id || `${call.i}-${s.tools.length}`,
        name: tc.name || 'tool',
        ...classifyTool(tc.name, input),
        input,
        ts: Date.parse(tc.timestamp || '') || ts,
        callIndex: call.i,
        resultTokens: estimateTokens(resultText(tc.result ?? tc.resultDisplay)),
        isError: tc.status === 'error' || tc.status === 'cancelled',
        sidechain: false,
      });
    }
  }
  if (!s.start && meta.startTime) s.start = s.end = Date.parse(meta.startTime) || 0;
  return s;
}

function resultText(r) {
  if (r == null) return '';
  if (typeof r === 'string') return r;
  if (Array.isArray(r)) return r.map(resultText).join('\n');
  if (typeof r === 'object') {
    const out = r.functionResponse?.response?.output ?? r.functionResponse?.response ?? r.output ?? r.text;
    if (out !== undefined) return typeof out === 'string' ? out : JSON.stringify(out);
  }
  return JSON.stringify(r);
}
