import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { weekStart, weeklyTrend, savingsSince } from '../src/trends.js';
import { readState, addMark, latestMark, stateFile } from '../src/lib/state.js';

let sessions;
let fx;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-t-')), { history: true });
  sessions = loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions;
});

test('weekStart is Monday 00:00 UTC', () => {
  assert.equal(new Date(weekStart(Date.parse('2026-11-20T15:00:00Z'))).toISOString(), '2026-11-16T00:00:00.000Z');
  assert.equal(new Date(weekStart(Date.parse('2026-11-16T00:00:00Z'))).toISOString(), '2026-11-16T00:00:00.000Z');
  assert.equal(new Date(weekStart(Date.parse('2026-11-22T23:59:00Z'))).toISOString(), '2026-11-16T00:00:00.000Z');
});

test('weeklyTrend has one ordered row per week with sessions', () => {
  const t = weeklyTrend(sessions);
  assert.equal(t.length, 6);
  for (let i = 1; i < t.length; i++) assert.ok(t[i].week > t[i - 1].week);
  const total = t.reduce((a, w) => a + w.sessions, 0);
  assert.equal(total, sessions.length);
  assert.ok(t.at(-1).pct < t[0].pct, 'lean recent weeks waste less');
});

test('savingsSince compares waste before and after a mark', () => {
  const s = savingsSince(sessions, { at: fx.markAt, note: 'fix' });
  assert.equal(s.ready, true);
  assert.ok(s.before.pct > s.after.pct);
  assert.ok(s.savedUsd > 0);
  assert.equal(s.improved, true);
  assert.equal(s.before.sessions + s.after.sessions, sessions.length);
});

test('savingsSince waits for sessions on both sides', () => {
  assert.equal(savingsSince(sessions, null), null);
  const s = savingsSince(sessions, { at: Date.parse('2030-01-01') });
  assert.equal(s.ready, false);
  assert.equal(s.after, 0);
});

test('savingsSince can be scoped to a project folder', () => {
  const s = savingsSince(sessions, { at: fx.markAt, project: '/somewhere/else' });
  assert.equal(s.ready, false);
});

test('state file records marks without content', () => {
  assert.deepEqual(readState(), { marks: [] });
  addMark({ note: 'applied fixes', project: '/p', at: 1000 });
  addMark({ note: 'x'.repeat(500), at: 2000 });
  const st = readState();
  assert.equal(st.marks.length, 2);
  assert.equal(latestMark(st).at, 2000);
  assert.equal(latestMark(st).note.length, 120);
  assert.deepEqual(Object.keys(st.marks[0]).sort(), ['at', 'note', 'project']);
  fs.writeFileSync(stateFile(), 'not json');
  assert.deepEqual(readState(), { marks: [] });
});
