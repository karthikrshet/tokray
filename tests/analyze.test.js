import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { analyze, gradeFor } from '../src/analyze.js';
import { newSession } from '../src/session.js';

let report;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  const fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-a-')));
  report = analyze(loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions, { now: Date.UTC(2026, 11, 4) });
});

test('totals add up across agents', () => {
  assert.equal(report.totals.sessions, 3);
  assert.equal(report.totals.calls, 12 + 2 + 4);
  assert.ok(report.totals.usd > 0);
  const agentSum = report.byAgent.reduce((t, a) => t + a.usd, 0);
  assert.ok(Math.abs(agentSum - report.totals.usd) < 1e-9);
  assert.deepEqual(
    report.byAgent.map((a) => a.key),
    ['claude-code', 'codex'],
  );
});

test('waste is a bounded fraction with a grade', () => {
  assert.ok(report.waste.usd > 0);
  assert.ok(report.waste.pct > 0 && report.waste.pct <= 0.9);
  assert.match(report.waste.grade, /^[A-F]$/);
});

test('top leak and per-detector breakdown are present', () => {
  assert.equal(report.topLeak.id, 'cache-breaks');
  assert.equal(report.byDetector.length, 6);
  assert.ok(report.totals.cacheHitRate > 0 && report.totals.cacheHitRate < 1);
});

test('sessions are listed most expensive first', () => {
  assert.equal(report.sessions[0].id, 'sess-main');
  assert.equal(report.generatedAt, '2026-12-04T00:00:00.000Z');
});

test('empty input gives a clean zero report', () => {
  const r = analyze([]);
  assert.equal(r.totals.usd, 0);
  assert.equal(r.waste.pct, 0);
  assert.equal(r.topLeak, null);
  assert.equal(r.waste.grade, 'A');
});

test('waste is capped at 90% of spend', () => {
  const calls = [{ i: 0, model: 'claude-sonnet-4-5', input: 0, output: 1, cacheWrite: 0, cacheRead: 0 }, { i: 1, model: 'claude-sonnet-4-5', input: 0, output: 1, cacheWrite: 0, cacheRead: 0 }];
  const tools = [{ kind: 'read', target: 'x', callIndex: 0, resultTokens: 900000, input: {} }];
  const r = analyze([newSession({ calls, tools })]);
  assert.ok(r.waste.pct <= 0.9 + 1e-12);
});

test('gradeFor boundaries', () => {
  assert.equal(gradeFor(0.05).grade, 'A');
  assert.equal(gradeFor(0.1).grade, 'B');
  assert.equal(gradeFor(0.29).grade, 'C');
  assert.equal(gradeFor(0.44).grade, 'D');
  assert.equal(gradeFor(0.9).grade, 'F');
});
