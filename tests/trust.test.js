// Trust guarantees, enforced in CI:
//  1. tokray never touches the network (every command runs with networking disabled).
//  2. tokray has zero runtime dependencies (only node: built-ins and relative imports).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFixtures } from './fixtures/build.js';
import { walk } from '../src/lib/fsutil.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'tokray.js');
const PRELOAD = path.join(ROOT, 'tests', 'helpers', 'no-network.cjs');
let fx;
let home;
before(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-trust-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-trust-')));
});

function offline(args, input) {
  const r = spawnSync(process.execPath, ['--require', PRELOAD, BIN, ...args], {
    encoding: 'utf8',
    input,
    cwd: fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-cwd-')),
    env: { ...process.env, NO_COLOR: '1', TOKRAY_HOME: home, GITHUB_STEP_SUMMARY: '' },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test('the network guard itself works (positive control)', () => {
  const r = spawnSync(process.execPath, ['--require', PRELOAD, '-e', "require('node:https').get('https://example.com')"], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /TOKRAY_NETWORK_BLOCKED: https.get/);
  const esm = spawnSync(process.execPath, ['--require', PRELOAD, '--input-type=module', '-e', "import { request } from 'node:http'; request('http://example.com')"], { encoding: 'utf8' });
  assert.match(esm.stderr, /TOKRAY_NETWORK_BLOCKED: http.request/);
});

const dirs = () => ['--claude-dir', fx.claudeDir, '--codex-dir', fx.codexDir, '--since', 'all'];
const COMMANDS = [
  ['scan'],
  ['scan', '--json'],
  ['scan', '--md'],
  ['sessions'],
  ['fix'],
  ['detectors'],
  ['--help'],
];

for (const cmd of COMMANDS) {
  test(`offline: tokray ${cmd.join(' ')}`, () => {
    const r = offline([...cmd, ...dirs()]);
    assert.ok(!r.err.includes('TOKRAY_NETWORK_BLOCKED'), r.err);
    assert.equal(r.code, 0, r.err);
  });
}

test('offline: dashboard, wrapped and fix --apply write files without network', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-trust-out-'));
  for (const cmd of [
    ['dashboard', '--out', path.join(out, 'd.html')],
    ['wrapped', '--out', path.join(out, 'c.svg')],
    ['fix', '--apply'],
  ]) {
    const r = offline([...cmd, ...dirs()]);
    assert.ok(!r.err.includes('TOKRAY_NETWORK_BLOCKED'), `${cmd[0]}: ${r.err}`);
    assert.equal(r.code, 0, `${cmd[0]}: ${r.err}`);
  }
});

test('offline: tokray statusline', () => {
  const transcript = path.join(fx.claudeDir, '-home-dev-shop', 'sess-main.jsonl');
  const r = offline(['statusline'], JSON.stringify({ transcript_path: transcript }));
  assert.ok(!r.err.includes('TOKRAY_NETWORK_BLOCKED'), r.err);
  assert.match(r.out, /^🩻/);
});

test('offline: tokray ci', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-trust-ci-'));
  const git = (...a) => execFileSync('git', a, { cwd: d, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  fs.writeFileSync(path.join(d, 'CLAUDE.md'), 'x');
  git('add', '.');
  git('commit', '-q', '-m', 'x');
  const r = offline(['ci', '--base', 'HEAD', '--path', d]);
  assert.ok(!r.err.includes('TOKRAY_NETWORK_BLOCKED'), r.err);
  assert.equal(r.code, 0, r.err);
});

test('package.json declares no runtime dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies', 'bundledDependencies']) {
    assert.ok(!pkg[key] || Object.keys(pkg[key]).length === 0, `${key} must be empty`);
  }
});

test('shipped code only imports node: built-ins and relative files', () => {
  const files = [...walk(path.join(ROOT, 'src'), (p) => p.endsWith('.js')), ...walk(path.join(ROOT, 'bin'), (p) => p.endsWith('.js'))].filter((f) => !f.includes(`${path.sep}assets${path.sep}`));
  assert.ok(files.length > 20);
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] || m[2] || m[3];
      if (!spec.startsWith('node:') && !spec.startsWith('./') && !spec.startsWith('../')) bad.push(`${path.relative(ROOT, f)} → ${spec}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('shipped code contains no network APIs', () => {
  const files = walk(path.join(ROOT, 'src'), (p) => p.endsWith('.js')).filter((f) => !f.includes(`${path.sep}assets${path.sep}`));
  const hits = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    if (/from ['"]node:(https?|net|tls|dgram|dns)['"]|\bfetch\(|new WebSocket|XMLHttpRequest/.test(src)) hits.push(path.relative(ROOT, f));
  }
  assert.deepEqual(hits, []);
});
