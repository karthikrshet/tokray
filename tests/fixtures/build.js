// Builds realistic, deterministic Claude Code + Codex transcripts into a directory.
// Used by the tests and by `npm run demo`. Every waste pattern tokray detects appears here once.
import fs from 'node:fs';
import path from 'node:path';

const T0 = Date.parse('2026-11-20T09:00:00.000Z');
const at = (sec) => new Date(T0 + sec * 1000).toISOString();
const text = (tokens) => 'x'.repeat(tokens * 4);

export function buildFixtures(root, { history = false } = {}) {
  const projectDir = path.join(root, 'projects', 'shop');
  fs.mkdirSync(path.join(projectDir, '.claude'), { recursive: true });
  // ~3.5k token CLAUDE.md: loaded on every call
  fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Shop\n\n' + '- Always follow the style guide.\n'.repeat(450));
  fs.writeFileSync(path.join(projectDir, 'AGENTS.md'), '# Agents\n\nKeep it short.\n');

  const claudeDir = path.join(root, 'claude');
  const codexDir = path.join(root, 'codex');
  writeJsonl(path.join(claudeDir, '-home-dev-shop', 'sess-main.jsonl'), mainSession(projectDir));
  writeJsonl(path.join(claudeDir, '-home-dev-shop', 'sess-tiny.jsonl'), tinySession(projectDir));
  writeJsonl(path.join(codexDir, '2026', '11', '20', 'rollout-2026-11-20T10-00-00-abc.jsonl'), codexSession(projectDir));
  const geminiDir = path.join(root, 'gemini');
  const opencodeDir = path.join(root, 'opencode');
  fs.mkdirSync(path.join(geminiDir, 'a1b2c3d4e5f6a7b8', 'chats'), { recursive: true });
  fs.writeFileSync(path.join(geminiDir, 'a1b2c3d4e5f6a7b8', 'chats', 'session-2026-11-21T08-00-gem1.json'), JSON.stringify(geminiSession()));
  writeOpencode(opencodeDir, projectDir);
  if (history) {
    // Weekly history: wasteful weeks before 2026-11-24, lean weeks after (for trends and savings).
    const weeks = [
      ['2026-10-29T09:00:00Z', 3],
      ['2026-11-05T09:00:00Z', 3],
      ['2026-11-12T09:00:00Z', 2],
      ['2026-11-26T09:00:00Z', 0],
      ['2026-12-02T09:00:00Z', 0],
    ];
    weeks.forEach(([iso, dupes], i) => writeJsonl(path.join(claudeDir, '-home-dev-shop', `hist-${i}.jsonl`), historySession(projectDir, Date.parse(iso), dupes, `hist-${i}`)));
  }
  return { root, claudeDir, codexDir, geminiDir, opencodeDir, projectDir, markAt: Date.parse('2026-11-24T00:00:00Z') };
}

function writeJsonl(file, rows) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n') + '\n');
}

function mainSession(cwd) {
  const rows = [];
  let n = 0;
  let sec = 0;
  const base = { sessionId: 'sess-main', cwd, gitBranch: 'main', version: '2.1.0' };
  const model = 'claude-opus-4-5-20251101';
  // cacheRead grows as context grows; we pass explicit usage per step.
  const assistant = (usage, content, extra = {}) => {
    n++;
    sec += 20;
    const id = `msg_${n}`;
    const blocks = Array.isArray(content) ? content : [content];
    // One entry per block, each repeating usage — like real Claude Code output.
    for (const b of blocks) {
      rows.push({ ...base, ...extra, type: 'assistant', timestamp: at(sec), uuid: `u${n}-${rows.length}`, requestId: `req_${n}`, message: { id, role: 'assistant', model, content: [b], usage } });
    }
  };
  const tool = (id, name, input) => ({ type: 'tool_use', id, name, input });
  const result = (id, tokens, isError = false) => {
    sec += 2;
    rows.push({ ...base, type: 'user', timestamp: at(sec), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text(tokens), is_error: isError }] } });
  };
  const u = (input, output, cacheWrite, cacheRead) => ({ input_tokens: input, output_tokens: output, cache_creation_input_tokens: cacheWrite, cache_read_input_tokens: cacheRead });

  rows.push({ ...base, type: 'user', timestamp: at(0), message: { role: 'user', content: 'Fix the checkout bug' } });
  // 1: read big file (12k)                       → repeated read #1
  assistant(u(5, 120, 20000, 0), [{ type: 'text', text: 'Looking.' }, tool('t1', 'Read', { file_path: `${cwd}/src/checkout.js` })]);
  result('t1', 12000);
  // 2: read lockfile (40k)                       → oversized output
  assistant(u(4, 90, 12500, 20000), tool('t2', 'Read', { file_path: `${cwd}/package-lock.json` }));
  result('t2', 40000);
  // 3: read checkout.js again                   → repeated read #2
  assistant(u(4, 80, 41000, 32500), tool('t3', 'Read', { file_path: `${cwd}/src/checkout.js` }));
  result('t3', 12000);
  // 4-6: same failing test command three times  → retry loop + error streak
  assistant(u(4, 60, 12100, 73500), tool('t4', 'Bash', { command: 'npm test' }));
  result('t4', 3000, true);
  assistant(u(4, 60, 3100, 85600), tool('t5', 'Bash', { command: 'npm test' }));
  result('t5', 3000, true);
  assistant(u(4, 60, 3100, 88700), tool('t6', 'Bash', { command: 'npm test' }));
  result('t6', 3000, true);
  // 7: edit CLAUDE.md mid-session
  assistant(u(4, 200, 3100, 91800), tool('t7', 'Edit', { file_path: `${cwd}/CLAUDE.md`, old_string: 'a', new_string: 'b' }));
  result('t7', 50);
  // 8: cache break right after instructions edit → prefix changed
  assistant(u(4, 150, 95000, 0), tool('t8', 'Read', { file_path: `${cwd}/src/checkout.js` }));
  result('t8', 12000);
  // 9: user goes idle 10 minutes, cache expires
  sec += 600;
  rows.push({ ...base, type: 'user', timestamp: at(sec), message: { role: 'user', content: 'ok continue' } });
  assistant(u(4, 300, 107000, 0), { type: 'text', text: 'Done.' });
  // compaction, then a couple of cheap calls
  rows.push({ ...base, type: 'system', subtype: 'compact_boundary', timestamp: at(sec + 5), content: 'Conversation compacted' });
  assistant(u(4, 100, 8000, 0), tool('t9', 'Bash', { command: 'git status' }));
  result('t9', 100);
  assistant(u(4, 80, 200, 8000), { type: 'text', text: 'All good.' });
  // subagent call
  assistant(u(4, 50, 5000, 0), { type: 'text', text: 'side' }, { isSidechain: true });
  rows.push('{"type":"assistant", "truncated');
  return rows;
}

function tinySession(cwd) {
  const base = { sessionId: 'sess-tiny', cwd };
  const model = 'claude-opus-4-5-20251101';
  return [
    { ...base, type: 'user', timestamp: at(7200), message: { role: 'user', content: 'what does git stash do?' } },
    { ...base, type: 'assistant', timestamp: at(7205), message: { id: 'm_t1', model, content: [{ type: 'text', text: 'It shelves changes.' }], usage: { input_tokens: 10, output_tokens: 80, cache_creation_input_tokens: 18000, cache_read_input_tokens: 0 } } },
    { ...base, type: 'assistant', timestamp: at(7230), message: { id: 'm_t2', model, content: [{ type: 'text', text: 'Use git stash pop.' }], usage: { input_tokens: 10, output_tokens: 60, cache_creation_input_tokens: 200, cache_read_input_tokens: 18000 } } },
  ];
}

function codexSession(cwd) {
  const t = (sec) => at(3600 + sec);
  const rows = [
    { timestamp: t(0), type: 'session_meta', payload: { id: 'codex-1', cwd, timestamp: t(0) } },
    { timestamp: t(1), type: 'turn_context', payload: { cwd, model: 'gpt-5-codex' } },
  ];
  let total = 0;
  const count = (input, cached, output) => {
    total += input + output;
    rows.push({ timestamp: t(rows.length * 10), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output, reasoning_output_tokens: 0, total_tokens: input + output }, total_token_usage: { total_tokens: total } } } });
  };
  const call = (id, script) => rows.push({ timestamp: t(rows.length * 10), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', script] }), call_id: id } });
  const out = (id, tokens, code = 0) => rows.push({ timestamp: t(rows.length * 10), type: 'response_item', payload: { type: 'function_call_output', call_id: id, output: JSON.stringify({ output: text(tokens), metadata: { exit_code: code } }) } });

  call('c1', 'cat src/cart.ts');
  count(9000, 0, 200);
  out('c1', 6000);
  call('c2', 'cat src/cart.ts');
  count(15500, 9000, 150);
  out('c2', 6000);
  // duplicate token_count event (Codex sometimes emits twice) must be ignored
  rows.push(JSON.parse(JSON.stringify(rows[rows.length - 2])));
  call('c3', "sed -n '1,400p' src/cart.ts");
  count(21700, 15500, 120);
  out('c3', 6000);
  count(27900, 21700, 400);
  return rows;
}

/** A 10-call Sonnet session; `dupes` extra re-reads of a 10k-token file make it wasteful. */
function historySession(cwd, t0, dupes, id) {
  const rows = [];
  const base = { sessionId: id, cwd };
  const iso = (sec) => new Date(t0 + sec * 1000).toISOString();
  let ctx = 15000;
  for (let i = 0; i < 10; i++) {
    const usage = { input_tokens: 5, output_tokens: 300, cache_creation_input_tokens: i === 0 ? ctx : 2500, cache_read_input_tokens: i === 0 ? 0 : ctx };
    const reread = i > 0 && i <= dupes;
    const content = [{ type: 'tool_use', id: `${id}-t${i}`, name: 'Read', input: { file_path: `${cwd}/src/${reread || i === 0 ? 'big' : 'f' + i}.js` } }];
    rows.push({ ...base, type: 'assistant', timestamp: iso(i * 30), message: { id: `${id}-m${i}`, model: 'claude-sonnet-4-5', content, usage } });
    const size = reread || i === 0 ? 10000 : 1500;
    rows.push({ ...base, type: 'user', timestamp: iso(i * 30 + 5), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `${id}-t${i}`, content: text(size) }] } });
    ctx += i === 0 ? 0 : 2500;
  }
  return rows;
}

function geminiSession() {
  const t = (sec) => new Date(Date.parse('2026-11-21T08:00:00Z') + sec * 1000).toISOString();
  const tool = (id, name, args, out, status = 'success') => ({ id, name, args, status, result: [{ functionResponse: { id, name, response: { output: out } } }] });
  return {
    sessionId: 'gem-1',
    projectHash: 'a1b2c3d4e5f6a7b8',
    startTime: t(0),
    messages: [
      { id: 'u1', timestamp: t(0), type: 'user', content: 'refactor the cart' },
      { id: 'g1', timestamp: t(5), type: 'gemini', model: 'gemini-2.5-pro', content: '', tokens: { input: 12000, output: 300, cached: 0, thoughts: 200, tool: 0, total: 12500 }, toolCalls: [tool('g-t1', 'read_file', { absolute_path: '/home/dev/shop/src/cart.ts' }, text(9000))] },
      { id: 'g2', timestamp: t(15), type: 'gemini', model: 'gemini-2.5-pro', content: '', tokens: { input: 21500, output: 200, cached: 12000, thoughts: 100, tool: 0, total: 21800 }, toolCalls: [tool('g-t2', 'read_file', { absolute_path: '/home/dev/shop/src/cart.ts' }, text(9000))] },
      { id: 'g3', timestamp: t(25), type: 'gemini', model: 'gemini-2.5-pro', content: 'done', tokens: { input: 31000, output: 400, cached: 21500, thoughts: 0, tool: 0, total: 31400 }, toolCalls: [tool('g-t3', 'run_shell_command', { command: 'npm test' }, 'fail', 'error')] },
    ],
  };
}

function writeOpencode(dataDir, cwd) {
  const sid = 'ses_oc1';
  const w = (rel, obj) => {
    const f = path.join(dataDir, 'storage', ...rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(obj));
  };
  const t0 = Date.parse('2026-11-22T10:00:00Z');
  w(['session', 'proj1', `${sid}.json`], { id: sid, directory: cwd, title: 'fix tests', time: { created: t0, updated: t0 + 60000 } });
  w(['message', sid, 'msg_u1.json'], { id: 'msg_u1', sessionID: sid, role: 'user', time: { created: t0 } });
  const asst = (n, tokens) => w(['message', sid, `msg_a${n}.json`], { id: `msg_a${n}`, sessionID: sid, role: 'assistant', modelID: 'claude-sonnet-4-5', providerID: 'anthropic', path: { cwd, root: cwd }, time: { created: t0 + n * 10000 }, tokens });
  const part = (n, p, tool, input, output, status = 'completed') => w(['part', `msg_a${n}`, `prt_${n}${p}.json`], { id: `prt_${n}${p}`, messageID: `msg_a${n}`, sessionID: sid, type: 'tool', tool, callID: `call_${n}${p}`, state: { status, input, output } });
  asst(1, { input: 8000, output: 150, reasoning: 0, cache: { read: 0, write: 14000 } });
  part(1, 'a', 'read', { filePath: `${cwd}/yarn.lock` }, text(30000));
  asst(2, { input: 30, output: 120, reasoning: 0, cache: { read: 14000, write: 30100 } });
  part(2, 'a', 'bash', { command: 'npm test' }, 'ok');
  asst(3, { input: 30, output: 400, reasoning: 50, cache: { read: 44100, write: 600 } });
}
