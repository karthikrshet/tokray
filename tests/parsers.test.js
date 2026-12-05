import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { parseClaudeFile, parseClaudeRows } from '../src/parsers/claude.js';
import { parseCodexFile } from '../src/parsers/codex.js';
import { loadSessions } from '../src/parsers/index.js';

let fx;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-p-')));
});

const claudeMain = () => parseClaudeFile(path.join(fx.claudeDir, '-home-dev-shop', 'sess-main.jsonl'));

test('claude: dedupes usage repeated across content blocks', () => {
  const s = claudeMain();
  // 12 distinct API responses, even though some span two JSONL lines
  assert.equal(s.calls.length, 12);
  assert.equal(s.calls[0].cacheWrite, 20000);
  assert.equal(s.calls[0].model, 'claude-opus-4-5-20251101');
});

test('claude: links tool results to tool calls', () => {
  const s = claudeMain();
  const lock = s.tools.find((t) => t.target.endsWith('package-lock.json'));
  assert.equal(lock.kind, 'read');
  assert.equal(lock.resultTokens, 40000);
  assert.equal(lock.callIndex, 1);
  const failing = s.tools.filter((t) => t.isError);
  assert.equal(failing.length, 3);
});

test('claude: records compaction, sidechain, cwd and corrupt lines', () => {
  const s = claudeMain();
  assert.deepEqual(s.compactions, [9]);
  assert.equal(s.calls.at(-1).sidechain, true);
  assert.equal(s.cwd, fx.projectDir);
  assert.equal(s.project, 'shop');
  assert.equal(s.badLines, 1);
  assert.ok(s.end > s.start);
});

test('claude: ignores synthetic messages and unknown rows', () => {
  const s = parseClaudeRows([null, 7, { type: 'assistant', message: { model: '<synthetic>', usage: { output_tokens: 5 } } }]);
  assert.equal(s.calls.length, 0);
});

test('claude: keeps the largest streamed output count', () => {
  const s = parseClaudeRows([
    { type: 'assistant', message: { id: 'a', model: 'm', usage: { output_tokens: 3 } } },
    { type: 'assistant', message: { id: 'a', model: 'm', usage: { output_tokens: 90 } } },
  ]);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].output, 90);
});

test('codex: splits cached input and skips duplicate token events', () => {
  const s = parseCodexFile(path.join(fx.codexDir, '2026', '11', '20', 'rollout-2026-11-20T10-00-00-abc.jsonl'));
  assert.equal(s.agent, 'codex');
  assert.equal(s.calls.length, 4);
  assert.equal(s.calls[1].input, 6500);
  assert.equal(s.calls[1].cacheRead, 9000);
  assert.equal(s.calls[0].model, 'gpt-5-codex');
  assert.equal(s.id, 'codex-1');
});

test('codex: shell reads become read tools with targets', () => {
  const s = parseCodexFile(path.join(fx.codexDir, '2026', '11', '20', 'rollout-2026-11-20T10-00-00-abc.jsonl'));
  assert.equal(s.tools.length, 3);
  assert.ok(s.tools.every((t) => t.kind === 'read' && t.target === 'src/cart.ts'));
  assert.equal(s.tools[0].resultTokens, 6000);
  assert.deepEqual(
    s.tools.map((t) => t.callIndex),
    [0, 1, 2],
  );
});

test('loadSessions finds both agents and filters', () => {
  const opts = { claudeDir: fx.claudeDir, codexDir: fx.codexDir };
  const all = loadSessions(opts);
  assert.equal(all.sessions.length, 3);
  assert.equal(all.scanned.length, 4);
  assert.equal(loadSessions({ ...opts, agent: 'codex' }).sessions.length, 1);
  assert.equal(loadSessions({ ...opts, project: 'nope' }).sessions.length, 0);
  assert.equal(loadSessions({ ...opts, since: Date.now() + 1e9 }).sessions.length, 0);
  assert.throws(() => loadSessions({ ...opts, agent: 'vim' }), /Unknown agent/);
  assert.equal(loadSessions({ ...opts, agent: 'gemini' }).sessions.length, 0);
});

test('loadSessions reports missing directories instead of failing', () => {
  const r = loadSessions({ claudeDir: '/nope/a', codexDir: '/nope/b', geminiDir: '/nope/c', opencodeDir: '/nope/d' });
  assert.equal(r.sessions.length, 0);
  assert.ok(r.scanned.every((x) => x.found === false));
});

test('--since counts only calls inside the window, not whole sessions (#9)', () => {
  const opts = { claudeDir: fx.claudeDir, codexDir: fx.codexDir };
  // the main fixture session runs 09:00–09:13 on Nov 20; cut it at 09:03
  const since = Date.parse('2026-11-20T09:03:00Z');
  const all = loadSessions(opts).sessions.find((s) => s.id === 'sess-main');
  const cut = loadSessions({ ...opts, since }).sessions.find((s) => s.id === 'sess-main');
  assert.ok(cut.calls.length < all.calls.length);
  assert.ok(cut.calls.every((c) => !c.ts || c.ts >= since));
  assert.ok(cut.start >= since);
  assert.ok(cut.tools.every((t) => t.callIndex >= 0 && t.callIndex < cut.calls.length));
});

test('claude: reads 1-hour cache writes from usage.cache_creation (#10)', () => {
  const s = parseClaudeRows([{ type: 'assistant', message: { id: 'a', model: 'claude-sonnet-4-5', usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 700, cache_creation: { ephemeral_5m_input_tokens: 35, ephemeral_1h_input_tokens: 665 } } } }]);
  assert.equal(s.calls[0].cacheWrite, 700);
  assert.equal(s.calls[0].cacheWrite1h, 665);
});
