import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { runDetectors, DETECTORS } from '../src/detectors/index.js';
import { explain } from '../src/detectors/cache-breaks.js';
import { measureContextFiles } from '../src/detectors/context-files.js';
import { isGenerated, isInstructionFile, severity, shortPath } from '../src/detectors/util.js';
import { newSession } from '../src/session.js';

let sessions;
let findings;
let fx;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-d-')));
  sessions = loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions;
  findings = runDetectors(sessions);
});

const of = (id) => findings.filter((f) => f.detector === id);

test('every detector has id, title, description and detect()', () => {
  for (const d of DETECTORS) {
    assert.match(d.id, /^[a-z-]+$/);
    assert.ok(d.title && d.description);
    assert.equal(typeof d.detect, 'function');
  }
});

test('findings are sorted by wasted money', () => {
  for (let i = 1; i < findings.length; i++) assert.ok(findings[i - 1].wastedUsd >= findings[i].wastedUsd);
  for (const f of findings) {
    assert.ok(f.wastedUsd >= 0);
    assert.ok(['high', 'medium', 'low'].includes(f.severity));
    assert.ok(f.fix.length > 20);
  }
});

test('repeated-reads: flags unchanged re-reads in both agents', () => {
  const r = of('repeated-reads');
  assert.equal(r.length, 2);
  const claude = r.find((f) => f.session.agent === 'claude-code');
  assert.equal(claude.meta.count, 3);
  assert.equal(claude.title, 'src/checkout.js read 3× without changes');
  assert.ok(r.find((f) => f.session.agent === 'codex' && f.meta.target === 'src/cart.ts'));
});

test('repeated-reads: an edit in between makes the next read legitimate', () => {
  const tool = (kind, callIndex) => ({ kind, target: 'a.js', callIndex, resultTokens: 5000, input: {} });
  const s = newSession({ calls: Array.from({ length: 5 }, (_, i) => ({ i, model: 'claude-sonnet-4-5' })), tools: [tool('read', 0), tool('edit', 1), tool('read', 2)] });
  assert.equal(runDetectors([s], { only: ['repeated-reads'] }).length, 0);
});

test('repeated-reads: different line ranges are not duplicates', () => {
  const t = (offset, callIndex) => ({ kind: 'read', target: 'a.js', callIndex, resultTokens: 500, input: { offset, limit: 100 } });
  const s = newSession({ calls: [{ i: 0, model: 'x' }, { i: 1, model: 'x' }], tools: [t(0, 0), t(100, 1)] });
  assert.equal(runDetectors([s], { only: ['repeated-reads'] }).length, 0);
});

test('oversized-output: lockfile read is flagged as generated with an auto-fix', () => {
  const lock = of('oversized-output').find((f) => f.meta.target.endsWith('package-lock.json'));
  assert.ok(lock);
  assert.equal(lock.fixId, 'deny-read');
  assert.equal(lock.meta.generated, true);
});

test('oversized-output: does not double count a duplicate read', () => {
  const dupTitles = of('oversized-output').map((f) => f.evidence[0]);
  // only the first checkout.js read (call #1) may appear as oversized
  assert.ok(!dupTitles.some((e) => e.startsWith('call #3') || e.startsWith('call #8')));
});

test('retry-loops: identical failing command is one finding, not also a streak', () => {
  const r = of('retry-loops');
  assert.equal(r.length, 1);
  assert.equal(r[0].meta.count, 3);
  assert.equal(r[0].meta.failed, 3);
});

test('retry-loops: varied failing calls are an error streak', () => {
  const calls = Array.from({ length: 4 }, (_, i) => ({ i, model: 'claude-sonnet-4-5', input: 0, output: 50, cacheWrite: 0, cacheRead: 1000 }));
  const t = (cmd, i) => ({ kind: 'shell', name: 'Bash', target: cmd, input: { command: cmd }, callIndex: i, resultTokens: 200, isError: true });
  const s = newSession({ calls, tools: [t('a', 0), t('b', 1), t('c', 2)] });
  const f = runDetectors([s], { only: ['retry-loops'] });
  assert.equal(f.length, 1);
  assert.equal(f[0].title, '3 failing tool calls in a row');
});

test('cache-breaks: explains instruction edits and idle expiry', () => {
  const reasons = of('cache-breaks').map((f) => f.meta.reason).sort();
  assert.deepEqual(reasons, ['expired', 'instructions-edited']);
});

test('cache-breaks: compaction rebuilds are expected, not waste', () => {
  const ev = of('cache-breaks').flatMap((f) => f.evidence);
  assert.ok(!ev.some((e) => e.startsWith('call #10 ')));
});

test('cache-breaks: explain() detects model switches and unknown prefix changes', () => {
  const s = newSession({});
  assert.equal(explain(s, { model: 'a', i: 0, ts: 0 }, { model: 'b', i: 1, ts: 0 }).code, 'model-switch');
  assert.equal(explain(s, { model: 'a', i: 0, ts: 1000 }, { model: 'a', i: 1, ts: 2000 }).code, 'prefix-changed');
  assert.equal(explain(s, { model: 'a', i: 0, ts: 1 }, { model: 'a', i: 1, ts: 400e3 }).code, 'expired');
});

test('context-files: measures CLAUDE.md for claude and AGENTS.md for codex', () => {
  const claude = measureContextFiles('claude-code', fx.projectDir);
  assert.equal(claude.length, 1);
  assert.ok(claude[0].tokens > 3000);
  const codex = measureContextFiles('codex', fx.projectDir);
  assert.equal(codex.length, 1);
  assert.ok(codex[0].file.endsWith('AGENTS.md'));
  assert.deepEqual(measureContextFiles('other', fx.projectDir), []);
  const f = of('context-files');
  assert.equal(f.length, 1);
  assert.equal(f[0].session.agent, 'claude-code');
});

test('model-overkill: flags the tiny Opus session only', () => {
  const f = of('model-overkill');
  assert.equal(f.length, 1);
  assert.equal(f[0].session.id, 'sess-tiny');
  assert.equal(f[0].severity, 'low');
});

test('thresholds can be overridden', () => {
  const f = runDetectors(sessions, { thresholds: { oversizedTokens: 100000 }, only: ['oversized-output'] });
  assert.equal(f.length, 0);
});

test('util helpers', () => {
  assert.ok(isGenerated('/a/node_modules/x/index.js'));
  assert.ok(isGenerated('pnpm-lock.yaml'));
  assert.ok(isGenerated('dist/app.min.js'));
  assert.ok(!isGenerated('src/app.js'));
  assert.ok(isInstructionFile('/p/CLAUDE.md'));
  assert.ok(isInstructionFile('/p/.claude/settings.json'));
  assert.ok(isInstructionFile('/p/.claude/rules/x.md'));
  assert.ok(!isInstructionFile('/p/README.md'));
  assert.equal(severity(2), 'high');
  assert.equal(severity(0.2), 'medium');
  assert.equal(severity(0.01), 'low');
  assert.equal(shortPath('/p/src/a.js', '/p'), 'src/a.js');
  assert.equal(shortPath('/q/a.js', '/p'), '/q/a.js');
});

test('shortPath handles Windows paths and sibling folders', () => {
  assert.equal(shortPath('C:\\code\\shop\\src\\a.js', 'C:\\code\\shop'), 'src/a.js');
  assert.equal(shortPath('/p-other/a.js', '/p'), '/p-other/a.js');
  assert.equal(shortPath('/p/a.js', '/p/'), 'a.js');
});

test('cache doctor uses the 1-hour TTL when the session wrote to the 1h cache (#10)', async () => {
  const { ttlBefore } = await import('../src/detectors/cache-breaks.js');
  const call = (i, ts, cacheWrite, cacheRead, cacheWrite1h = 0) => ({ i, ts, model: 'claude-sonnet-4-5', input: 5, output: 50, cacheWrite, cacheRead, cacheWrite1h, sidechain: false });
  const t0 = Date.parse('2026-11-20T09:00:00Z');
  // 20-minute idle gap, then a full rebuild
  const mk = (oneHour) =>
    newSession({ calls: [call(0, t0, 50000, 0, oneHour ? 50000 : 0), call(1, t0 + 30e3, 500, 50000, oneHour ? 500 : 0), call(2, t0 + 30e3 + 20 * 60e3, 51000, 0, oneHour ? 51000 : 0)] });
  const s5 = mk(false);
  const s1h = mk(true);
  assert.equal(ttlBefore(s5, s5.calls[1]), 300);
  assert.equal(ttlBefore(s1h, s1h.calls[1]), 3600);
  const r5 = runDetectors([s5], { only: ['cache-breaks'] });
  const r1h = runDetectors([s1h], { only: ['cache-breaks'] });
  assert.equal(r5[0].meta.reason, 'expired');
  assert.match(r5[0].evidence[0], /idle 20 min, 5m cache/);
  // a 20-minute gap does not expire a 1-hour cache, so it is not blamed on idling
  assert.notEqual(r1h[0].meta.reason, 'expired');
});
