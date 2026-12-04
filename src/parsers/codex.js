// OpenAI Codex CLI transcripts: ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl
//
// Rows look like { timestamp, type, payload }. Usage arrives as event_msg/token_count with
// `last_token_usage`, where input_tokens *includes* cached tokens. Codex sometimes emits the same
// token_count twice, so we skip events whose running total didn't change.
import path from 'node:path';
import { readJsonl } from '../lib/fsutil.js';
import { estimateTokens } from '../lib/tokens.js';
import { newSession, classifyTool, projectLabel } from '../session.js';

export const AGENT = 'codex';

export function parseCodexFile(file) {
  const { rows, bad } = readJsonl(file);
  return parseCodexRows(rows, { file, badLines: bad });
}

export function parseCodexRows(rows, { file = '', badLines = 0 } = {}) {
  const s = newSession({ agent: AGENT, file, badLines, id: path.basename(file, '.jsonl') });
  let model = 'unknown';
  let lastTotal = -1;
  let pendingCompaction = false;
  const pendingTools = [];
  const toolById = new Map();

  for (const e of rows) {
    if (!e || typeof e !== 'object') continue;
    const ts = Date.parse(e.timestamp || '') || 0;
    if (ts) {
      if (!s.start || ts < s.start) s.start = ts;
      if (ts > s.end) s.end = ts;
    }
    const p = e.payload || {};

    if (e.type === 'session_meta') {
      if (p.id) s.id = p.id;
      if (p.cwd) s.cwd = p.cwd;
      continue;
    }
    if (e.type === 'turn_context') {
      if (p.model) model = p.model;
      if (p.cwd && !s.cwd) s.cwd = p.cwd;
      continue;
    }
    if (e.type === 'compacted' || p.type === 'context_compacted') {
      pendingCompaction = true;
      continue;
    }

    if (e.type === 'response_item') {
      if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call') {
        const input = parseArguments(p.arguments ?? p.input ?? p.action);
        const name = p.name || (p.type === 'local_shell_call' ? 'local_shell' : 'tool');
        const tool = {
          id: p.call_id || p.id || `${s.tools.length}`,
          name,
          ...classifyTool(name, input),
          input,
          ts,
          callIndex: s.calls.length, // issued by the response whose usage arrives next
          resultTokens: 0,
          isError: false,
          sidechain: false,
        };
        s.tools.push(tool);
        pendingTools.push(tool);
        toolById.set(tool.id, tool);
      } else if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        const tool = toolById.get(p.call_id);
        if (tool) {
          const { text, exitCode } = parseOutput(p.output);
          tool.resultTokens += estimateTokens(text);
          if (exitCode !== undefined && exitCode !== 0) tool.isError = true;
        }
      }
      continue;
    }

    if (e.type === 'event_msg' && p.type === 'token_count') {
      const last = p.info?.last_token_usage;
      if (!last) continue;
      const total = p.info?.total_token_usage?.total_tokens;
      if (total !== undefined && total === lastTotal) continue;
      if (total !== undefined) lastTotal = total;
      const cached = last.cached_input_tokens || 0;
      const call = {
        i: s.calls.length,
        ts,
        model,
        input: Math.max(0, (last.input_tokens || 0) - cached),
        output: (last.output_tokens || 0) + (last.reasoning_output_tokens || 0),
        cacheWrite: 0,
        cacheRead: cached,
        sidechain: false,
      };
      if (pendingCompaction) {
        s.compactions.push(call.i);
        pendingCompaction = false;
      }
      s.calls.push(call);
      for (const t of pendingTools.splice(0)) t.callIndex = call.i;
    }
  }
  // Tools whose response never reported usage belong to the last call.
  for (const t of pendingTools) t.callIndex = Math.max(0, s.calls.length - 1);
  s.project = projectLabel(s.cwd, '');
  return s;
}

function parseArguments(a) {
  if (a && typeof a === 'object') return a;
  if (typeof a !== 'string') return {};
  try {
    const v = JSON.parse(a);
    return v && typeof v === 'object' ? v : { input: a };
  } catch {
    return { input: a };
  }
}

function parseOutput(o) {
  if (o == null) return { text: '' };
  if (typeof o === 'object') return { text: String(o.output ?? o.content ?? JSON.stringify(o)), exitCode: o.metadata?.exit_code };
  try {
    const v = JSON.parse(o);
    if (v && typeof v === 'object' && 'output' in v) return { text: String(v.output), exitCode: v.metadata?.exit_code };
  } catch {
    /* plain text output */
  }
  return { text: String(o) };
}
