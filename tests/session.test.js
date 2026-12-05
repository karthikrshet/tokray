import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyTool, shellReadTarget, shellCommand, projectLabel, callsCarrying, totals, newSession } from '../src/session.js';

test('classifyTool recognizes Claude Code tools', () => {
  assert.deepEqual(classifyTool('Read', { file_path: '/a/b.js' }), { kind: 'read', target: '/a/b.js' });
  assert.equal(classifyTool('Edit', { file_path: 'x' }).kind, 'edit');
  assert.equal(classifyTool('Grep', { pattern: 'foo' }).target, 'foo');
  assert.equal(classifyTool('WebFetch', { url: 'https://x.dev' }).kind, 'web');
  assert.equal(classifyTool('Task', { description: 'explore' }).kind, 'agent');
  assert.equal(classifyTool('mcp__github__get_issue', {}).kind, 'mcp');
  assert.equal(classifyTool('Weird', {}).kind, 'other');
});

test('classifyTool turns read-only shell commands into reads', () => {
  const r = classifyTool('shell', { command: ['bash', '-lc', 'cat src/app.js'] });
  assert.equal(r.kind, 'read');
  assert.equal(r.target, 'src/app.js');
  assert.equal(r.via, 'shell');
  assert.equal(classifyTool('Bash', { command: 'npm test' }).kind, 'shell');
});

test('apply_patch edits resolve their file', () => {
  const r = classifyTool('apply_patch', { input: '*** Begin Patch\n*** Update File: src/x.ts\n@@' });
  assert.deepEqual(r, { kind: 'edit', target: 'src/x.ts' });
});

test('shellReadTarget only matches single-file prints', () => {
  assert.equal(shellReadTarget('cat README.md'), 'README.md');
  assert.equal(shellReadTarget('nl -ba src/a.js'), 'src/a.js');
  assert.equal(shellReadTarget("sed -n '1,200p' src/a.js"), 'src/a.js');
  assert.equal(shellReadTarget('head -n 50 log.txt'), 'log.txt');
  assert.equal(shellReadTarget('cat a.js | grep x'), null);
  assert.equal(shellReadTarget('cat a > b'), null);
  assert.equal(shellReadTarget('npm test'), null);
});

test('shellCommand unwraps codex argv arrays', () => {
  assert.equal(shellCommand({ command: ['bash', '-lc', 'ls -la'] }), 'ls -la');
  assert.equal(shellCommand({ command: ['git', 'status'] }), 'git status');
  assert.equal(shellCommand({ cmd: 'pwd' }), 'pwd');
});

test('projectLabel prefers cwd basename', () => {
  assert.equal(projectLabel('/home/me/shop/'), 'shop');
  assert.equal(projectLabel('', '-home-me-shop'), 'shop');
  assert.equal(projectLabel('', ''), 'unknown');
});

test('callsCarrying stops at the next compaction', () => {
  const s = newSession({ calls: Array.from({ length: 10 }, (_, i) => ({ i })), compactions: [6] });
  assert.equal(callsCarrying(s, 2), 3);
  assert.equal(callsCarrying(s, 7), 2);
  assert.equal(callsCarrying(s, 9), 0);
  assert.equal(callsCarrying(s, 99), 0);
});

test('totals sums usage', () => {
  const s = newSession({
    calls: [
      { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 },
      { input: 1, output: 1, cacheWrite: 1, cacheRead: 1 },
    ],
  });
  assert.deepEqual(totals(s), { input: 2, output: 3, cacheWrite: 4, cacheRead: 5, calls: 2 });
});

test('clipSession drops calls and tools before the window and reindexes', async () => {
  const { clipSession } = await import('../src/session.js');
  const calls = [100, 200, 300, 400].map((ts, i) => ({ i, ts }));
  const tools = [{ callIndex: 0 }, { callIndex: 2 }, { callIndex: 3 }];
  const s = newSession({ calls, tools, compactions: [1, 3], start: 100 });
  const c = clipSession(s, 250);
  assert.deepEqual(c.calls.map((x) => [x.i, x.ts]), [[0, 300], [1, 400]]);
  assert.deepEqual(c.tools.map((t) => t.callIndex), [0, 1]);
  assert.deepEqual(c.compactions, [1]);
  assert.equal(c.start, 300);
  assert.equal(c.clippedCalls, 2);
  assert.equal(clipSession(s, 50), s);
  assert.equal(clipSession(s, 0), s);
  assert.equal(clipSession(s, 999), null);
});
