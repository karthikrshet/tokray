import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFixtures } from './fixtures/build.js';
import { statusLine, installStatusLine, copyProgram, STATUSLINE_COMMAND } from '../src/statusline.js';

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'tokray.js');
let fx;
let main;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-')));
  main = path.join(fx.claudeDir, '-home-dev-shop', 'sess-main.jsonl');
});

test('statusLine summarizes spend, context, cache and leaks', () => {
  const line = statusLine({ transcript_path: main, workspace: { current_dir: fx.projectDir } });
  assert.match(line, /^🩻 \$\d+\.\d\d · ctx [\d.]+k · cache \d+% · ⚠ \d+ leaks \$\d+\.\d\d/);
  assert.ok(!line.includes('\x1b['), 'no color unless asked');
  assert.ok(line.length < 120, line);
});

test('statusLine warns about a cache miss on the latest call', () => {
  const lines = fs.readFileSync(main, 'utf8').trim().split('\n');
  // keep everything up to (and including) the cache-expired call (#9)
  const upto = lines.findIndex((l) => l.includes('"msg_9"'));
  const cut = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl2-')), 's.jsonl');
  fs.writeFileSync(cut, lines.slice(0, upto + 1).join('\n'));
  assert.match(statusLine({ transcript_path: cut }), /cache miss: idle 10 min/);
});

test('statusLine handles missing and empty transcripts', () => {
  assert.match(statusLine({}), /waiting/);
  assert.match(statusLine({ transcript_path: '/no/such.jsonl' }), /waiting/);
  const empty = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl3-')), 'e.jsonl');
  fs.writeFileSync(empty, '');
  assert.match(statusLine({ transcript_path: empty }), /waiting/);
});

test('statusLine colors leaks orange when asked', () => {
  assert.match(statusLine({ transcript_path: main }, { color: true }), /\x1b\[38;5;208m⚠/);
});

test('installStatusLine writes settings, is idempotent and protects existing status lines', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-inst-'));
  const r1 = installStatusLine({ cwd });
  assert.equal(r1.changed, true);
  const file = path.join(cwd, '.claude', 'settings.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).statusLine, { type: 'command', command: STATUSLINE_COMMAND, padding: 0 });
  assert.equal(installStatusLine({ cwd }).changed, false);
  fs.writeFileSync(file, JSON.stringify({ model: 'opus', statusLine: { type: 'command', command: 'my-line' } }));
  const r3 = installStatusLine({ cwd });
  assert.equal(r3.ok, false);
  assert.match(r3.error, /--force/);
  const r4 = installStatusLine({ cwd, force: true });
  assert.equal(r4.ok, true);
  assert.ok(fs.existsSync(r4.backup));
  const after = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(after.model, 'opus');
  assert.equal(after.statusLine.command, STATUSLINE_COMMAND);
});

test('installStatusLine never overwrites invalid JSON', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-bad-'));
  fs.mkdirSync(path.join(cwd, '.claude'));
  fs.writeFileSync(path.join(cwd, '.claude', 'settings.json'), '{oops');
  assert.equal(installStatusLine({ cwd }).ok, false);
});

test('cli: statusline reads stdin JSON and prints one line', () => {
  const r = spawnSync(process.execPath, [BIN, 'statusline'], { input: JSON.stringify({ transcript_path: main }), encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim().split('\n').length, 1);
  assert.match(r.stdout, /^🩻 \$/);
  const bad = spawnSync(process.execPath, [BIN, 'statusline'], { input: 'not json', encoding: 'utf8' });
  assert.equal(bad.status, 0);
  assert.match(bad.stdout, /waiting/);
});

test('cli: statusline --install', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-cli-'));
  const r = spawnSync(process.execPath, [BIN, 'statusline', '--install'], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Status line installed/);
});

test('statusLine is fast enough to run on every refresh', () => {
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) statusLine({ transcript_path: main });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  assert.ok(ms < 100, `${ms.toFixed(1)}ms per refresh`);
});

test('the status line runs a local copy and never fetches a package', () => {
  assert.doesNotMatch(STATUSLINE_COMMAND, /npx|npm/);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-copy-'));
  copyProgram(path.join(home, '.tokray', 'cli'));
  const r = spawnSync('sh', ['-c', STATUSLINE_COMMAND], {
    env: { PATH: process.env.PATH, HOME: home },
    input: JSON.stringify({ transcript_path: main }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\S/);
});

test('installing again replaces the old npx command without --force', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-sl-old-'));
  const file = path.join(cwd, '.claude', 'settings.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify({ statusLine: { type: 'command', command: 'npx -y tokray statusline' } }));
  assert.equal(installStatusLine({ cwd }).changed, true);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).statusLine.command, STATUSLINE_COMMAND);
});
