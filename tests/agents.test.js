import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { parseGeminiFile, readGeminiMessages } from '../src/parsers/gemini.js';
import { listOpencodeSessions, parseOpencodeItem, buildSession } from '../src/parsers/opencode.js';
import { loadSessions } from '../src/parsers/index.js';
import { runDetectors } from '../src/detectors/index.js';

let fx;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-ag-')));
});
const geminiFile = () => path.join(fx.geminiDir, 'a1b2c3d4e5f6a7b8', 'chats', 'session-2026-11-21T08-00-gem1.json');

test('gemini: splits cached input, folds thoughts into output, links tools', () => {
  const s = parseGeminiFile(geminiFile());
  assert.equal(s.agent, 'gemini-cli');
  assert.equal(s.id, 'gem-1');
  assert.equal(s.calls.length, 3);
  assert.deepEqual([s.calls[1].input, s.calls[1].cacheRead, s.calls[1].output], [9500, 12000, 300]);
  assert.equal(s.tools.length, 3);
  assert.equal(s.tools[0].kind, 'read');
  assert.equal(s.tools[0].target, '/home/dev/shop/src/cart.ts');
  assert.equal(s.tools[0].resultTokens, 9000);
  assert.equal(s.tools[2].isError, true);
  assert.equal(s.project, 'a1b2c3d4');
});

test('gemini: reads JSONL snapshots and legacy arrays', () => {
  const snap = [JSON.stringify({ sessionId: 'x' }), JSON.stringify({ $set: { messages: [{ type: 'gemini', tokens: { input: 1 } }] } }), JSON.stringify({ $set: { messages: [{ type: 'gemini', tokens: { input: 1 } }, { type: 'gemini', tokens: { input: 2 } }] } }), 'garbage'].join('\n');
  const r = readGeminiMessages(snap);
  assert.equal(r.messages.length, 2);
  assert.equal(r.meta.sessionId, 'x');
  assert.equal(r.bad, 1);
  assert.equal(readGeminiMessages(JSON.stringify([{ type: 'user' }])).messages.length, 1);
  assert.equal(readGeminiMessages('').messages.length, 0);
});

test('opencode: file storage becomes a session with cwd, cache tokens and tools', () => {
  const items = listOpencodeSessions(fx.opencodeDir);
  assert.equal(items.length, 1);
  const [s] = parseOpencodeItem(items[0]);
  assert.equal(s.agent, 'opencode');
  assert.equal(s.cwd, fx.projectDir);
  assert.equal(s.project, 'shop');
  assert.equal(s.calls.length, 3);
  assert.deepEqual([s.calls[0].input, s.calls[0].cacheWrite, s.calls[2].output], [8000, 14000, 450]);
  assert.equal(s.tools[0].kind, 'read');
  assert.ok(s.tools[0].target.endsWith('yarn.lock'));
  assert.equal(s.tools[0].resultTokens, 30000);
});

test('opencode: subagent sessions are marked as sidechains', () => {
  const s = buildSession('s', 'f', [{ id: 'm', role: 'assistant', tokens: { input: 1, output: 1 } }], () => [], { parentID: 'p' });
  assert.equal(s.calls[0].sidechain, true);
});

test('opencode: missing folders list nothing', () => {
  assert.deepEqual(listOpencodeSessions('/no/such/dir'), []);
});

test('all four agents load together and feed the detectors', () => {
  const { sessions, scanned } = loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir, geminiDir: fx.geminiDir, opencodeDir: fx.opencodeDir });
  assert.deepEqual(scanned.map((x) => x.agent), ['claude-code', 'codex', 'gemini-cli', 'opencode']);
  assert.deepEqual(scanned.filter((x) => x.beta).map((x) => x.agent), ['gemini-cli', 'opencode']);
  assert.equal(new Set(sessions.map((s) => s.agent)).size, 4);
  const f = runDetectors(sessions);
  assert.ok(f.some((x) => x.session.agent === 'gemini-cli' && x.detector === 'repeated-reads'));
  assert.ok(f.some((x) => x.session.agent === 'opencode' && x.detector === 'oversized-output' && x.meta.generated));
  assert.equal(loadSessions({ geminiDir: fx.geminiDir, agent: 'gemini' }).sessions.length, 1);
  assert.equal(loadSessions({ opencodeDir: fx.opencodeDir, agent: 'opencode' }).sessions.length, 1);
});

test('opencode: reads the SQLite layout when node:sqlite is available', async (t) => {
  let sqlite;
  try {
    sqlite = await import('node:sqlite');
  } catch {
    t.skip('node:sqlite not available on this Node version');
    return;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-ocdb-'));
  const db = new sqlite.DatabaseSync(path.join(dir, 'opencode.db'));
  db.exec('CREATE TABLE session (id TEXT, directory TEXT, parent_id TEXT, data TEXT); CREATE TABLE message (id TEXT, session_id TEXT, data TEXT); CREATE TABLE part (id TEXT, message_id TEXT, session_id TEXT, data TEXT);');
  db.prepare('INSERT INTO session VALUES (?,?,?,?)').run('ses_db', '/home/dev/api', null, '{}');
  db.prepare('INSERT INTO message VALUES (?,?,?)').run('m1', 'ses_db', JSON.stringify({ role: 'assistant', modelID: 'gpt-5', time: { created: 1764000000000 }, tokens: { input: 100, output: 20, reasoning: 5, cache: { read: 50, write: 0 } } }));
  db.prepare('INSERT INTO part VALUES (?,?,?,?)').run('p1', 'm1', 'ses_db', JSON.stringify({ type: 'tool', tool: 'bash', callID: 'c1', state: { status: 'error', input: { command: 'make' }, output: 'boom' } }));
  db.close();
  const items = listOpencodeSessions(dir);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'sqlite');
  const [s] = parseOpencodeItem(items[0]);
  assert.equal(s.cwd, '/home/dev/api');
  assert.equal(s.calls[0].output, 25);
  assert.equal(s.tools[0].isError, true);
});
