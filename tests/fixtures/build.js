// Builds realistic, deterministic Claude Code + Codex transcripts into a directory.
// Used by the tests and by `npm run demo`. Every waste pattern tokray detects appears here once.
import fs from 'node:fs';
import path from 'node:path';

const T0 = Date.parse('2026-11-20T09:00:00.000Z');
const at = (sec) => new Date(T0 + sec * 1000).toISOString();
const text = (tokens) => 'x'.repeat(tokens * 4);

export function buildFixtures(root) {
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
  return { root, claudeDir, codexDir, projectDir };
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
