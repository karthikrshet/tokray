// Claude Code transcripts: ~/.claude/projects/<encoded-cwd>/<session-id>.jsonl
//
// Gotcha: Claude Code writes one JSONL entry per content block, and every entry of the same API
// response repeats the same `usage`. Summing usage per line double- or triple-counts cost, so we
// dedupe by message.id (falling back to requestId).
import path from 'node:path';
import { readJsonl } from '../lib/fsutil.js';
import { contentText, estimateTokens } from '../lib/tokens.js';
import { newSession, classifyTool, projectLabel } from '../session.js';

export const AGENT = 'claude-code';

export function parseClaudeFile(file) {
  const { rows, bad } = readJsonl(file);
  return parseClaudeRows(rows, { file, badLines: bad });
}

export function parseClaudeRows(rows, { file = '', badLines = 0 } = {}) {
  const s = newSession({ agent: AGENT, file, badLines, id: path.basename(file, '.jsonl') });
  const callByMsg = new Map();
  const toolById = new Map();
  let pendingCompaction = false;

  for (const e of rows) {
    if (!e || typeof e !== 'object') continue;
    const ts = Date.parse(e.timestamp || '') || 0;
    if (ts) {
      if (!s.start || ts < s.start) s.start = ts;
      if (ts > s.end) s.end = ts;
    }
    if (e.sessionId && !s.id) s.id = e.sessionId;
    if (e.cwd && !s.cwd) s.cwd = e.cwd;

    if (isCompaction(e)) {
      pendingCompaction = true;
      continue;
    }

    if (e.type === 'assistant' && e.message) {
      const m = e.message;
      if (m.model === '<synthetic>') continue;
      const key = m.id || e.requestId || e.uuid;
      let call = key ? callByMsg.get(key) : undefined;
      if (!call) {
        const u = m.usage || {};
        call = {
          i: s.calls.length,
          ts,
          model: m.model || 'unknown',
          input: u.input_tokens || 0,
          output: u.output_tokens || 0,
          cacheWrite: u.cache_creation_input_tokens || 0,
          // Claude Code often writes to the 1-hour cache (billed at 2× input instead of 1.25×).
          cacheWrite1h: u.cache_creation?.ephemeral_1h_input_tokens || 0,
          cacheRead: u.cache_read_input_tokens || 0,
          sidechain: Boolean(e.isSidechain),
        };
        if (pendingCompaction) {
          s.compactions.push(call.i);
          pendingCompaction = false;
        }
        s.calls.push(call);
        if (key) callByMsg.set(key, call);
      } else if (m.usage) {
        // Streaming entries can carry a growing output count; keep the largest.
        call.output = Math.max(call.output, m.usage.output_tokens || 0);
      }
      for (const block of Array.isArray(m.content) ? m.content : []) {
        if (block?.type !== 'tool_use') continue;
        const cls = classifyTool(block.name, block.input);
        const tool = {
          id: block.id,
          name: block.name,
          ...cls,
          input: block.input || {},
          ts,
          callIndex: call.i,
          resultTokens: 0,
          isError: false,
          sidechain: Boolean(e.isSidechain),
        };
        s.tools.push(tool);
        if (block.id) toolById.set(block.id, tool);
      }
      continue;
    }

    if (e.type === 'user' && Array.isArray(e.message?.content)) {
      for (const block of e.message.content) {
        if (block?.type !== 'tool_result') continue;
        const tool = toolById.get(block.tool_use_id);
        if (!tool) continue;
        tool.resultTokens += estimateTokens(contentText(block.content));
        if (block.is_error) tool.isError = true;
      }
    }
  }
  s.project = projectLabel(s.cwd, path.basename(path.dirname(file)));
  return s;
}

function isCompaction(e) {
  if (e.type === 'system' && (e.subtype === 'compact_boundary' || e.compactMetadata)) return true;
  if (e.isCompactSummary) return true;
  return false;
}
