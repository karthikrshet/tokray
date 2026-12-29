import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFixtures } from './fixtures/build.js';

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'tokray.js');
let fx;
let home;
before(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-cli-')));
});

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', TOKRAY_HOME: home, GITHUB_STEP_SUMMARY: '' }, ...opts });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const dirs = () => ['--claude-dir', fx.claudeDir, '--codex-dir', fx.codexDir, '--since', 'all'];

test('--version and --help', () => {
  assert.match(run(['--version']).out, /^\d+\.\d+\.\d+/);
  const h = run(['--help']);
  assert.equal(h.code, 0);
  assert.match(h.out, /Commands/);
  assert.match(h.out, /wrapped/);
  assert.match(h.out, /Built with Saarthi/);
});

test('scan is the default command', () => {
  const r = run(dirs());
  assert.equal(r.code, 0);
  assert.match(r.out, /Spent/);
  assert.match(r.out, /Top fixes/);
});

test('scan --json is parseable and --md is markdown', () => {
  const j = JSON.parse(run(['scan', '--json', ...dirs()]).out);
  assert.equal(j.totals.sessions, 3);
  assert.match(run(['scan', '--md', ...dirs()]).out, /^## 🩻 tokray report/);
});

test('scan --agent filters and --currency formats', () => {
  const j = JSON.parse(run(['scan', '--json', '--agent', 'codex', ...dirs()]).out);
  assert.equal(j.totals.sessions, 1);
  assert.match(run(['scan', '--currency', 'inr', '--rate', '90', ...dirs()]).out, /₹/);
});

test('empty transcript folders explain where tokray looked', () => {
  const r = run(['--claude-dir', '/nope/a', '--codex-dir', '/nope/b']);
  assert.equal(r.code, 0);
  assert.match(r.out, /No agent sessions found/);
  assert.match(r.out, /not found/);
});

test('bad input fails with a clear message', () => {
  const r = run(['--since', 'whenever', ...['--claude-dir', fx.claudeDir]]);
  assert.equal(r.code, 1);
  assert.match(r.err, /Invalid --since/);
  const u = run(['frobnicate']);
  assert.equal(u.code, 2);
  assert.match(u.err, /Unknown command/);
});

test('wrapped writes an svg card', () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-w-')), 'card.svg');
  const r = run(['wrapped', '--out', out, '--handle', '@karthik', ...dirs()]);
  assert.equal(r.code, 0);
  assert.match(fs.readFileSync(out, 'utf8'), /^<svg/);
  assert.match(r.out, /npx github:karthikrshet\/tokray/);
});

test('fix is a dry run until --apply', () => {
  const settings = path.join(fx.projectDir, '.claude', 'settings.json');
  const dry = run(['fix', ...dirs()]);
  assert.match(dry.out, /dry run/);
  assert.ok(!fs.existsSync(settings));
  const applied = run(['fix', '--apply', ...dirs()]);
  assert.equal(applied.code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(settings, 'utf8')).permissions.deny, ['Read(./package-lock.json)']);
  assert.match(run(['fix', '--apply', ...dirs()]).out, /already present/);
});

test('sessions lists the most expensive first', () => {
  const r = run(['sessions', ...dirs()]);
  assert.match(r.out.split('\n')[2], /sess-main/);
});

test('detectors lists all detectors', () => {
  const r = run(['detectors']);
  for (const id of ['repeated-reads', 'oversized-output', 'retry-loops', 'cache-breaks', 'context-files', 'model-overkill']) assert.match(r.out, new RegExp(id));
});

test('ci passes on an unchanged repo and fails on growth', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-ci-'));
  const git = (...a) => execFileSync('git', a, { cwd: d, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  fs.writeFileSync(path.join(d, 'AGENTS.md'), 'x'.repeat(2000));
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  assert.equal(run(['ci', '--base', 'HEAD', '--path', d]).code, 0);
  fs.writeFileSync(path.join(d, 'AGENTS.md'), 'x'.repeat(4000));
  const r = run(['ci', '--base', 'HEAD', '--path', d]);
  assert.equal(r.code, 1);
  assert.match(r.out, /❌/);
});

test('fix prints a paste-ready rules block', () => {
  const r = run(['fix', ...dirs()]);
  assert.match(r.out, /Token hygiene \(from tokray\)/);
});

test('dashboard writes a self-contained html file', () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-dash-')), 'd.html');
  const r = run(['dashboard', '--out', out, ...dirs()]);
  assert.equal(r.code, 0);
  assert.match(r.out, /Dashboard saved/);
  assert.match(fs.readFileSync(out, 'utf8'), /id="tokray-data"/);
});

test('mark records a change and scans then report savings', () => {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-mark-home-'));
  const hist = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-mark-')), { history: true });
  const env = { ...process.env, NO_COLOR: '1', TOKRAY_HOME: h };
  const go = (args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env });
  const hd = ['--claude-dir', hist.claudeDir, '--codex-dir', hist.codexDir, '--since', 'all'];
  assert.doesNotMatch(go(hd).stdout, /Since .* waste/);
  const m = go(['mark', 'trimmed', 'CLAUDE.md']);
  assert.equal(m.status, 0);
  assert.match(m.stdout, /trimmed CLAUDE.md/);
  // move the mark back to the fixture's "fix day" so both sides have sessions
  const file = path.join(h, '.tokray', 'state.json');
  const st = JSON.parse(fs.readFileSync(file, 'utf8'));
  st.marks[0].at = hist.markAt;
  fs.writeFileSync(file, JSON.stringify(st));
  const out = go(hd).stdout;
  assert.match(out, /Since Nov 24 \(trimmed CLAUDE.md\): waste \d+% → \d+%, saved/);
  assert.match(out, /Weekly trend/);
  assert.match(go(['scan', '--md', ...hd]).stdout, /### Weekly trend/);
  const j = JSON.parse(go(['scan', '--json', ...hd]).stdout);
  assert.equal(j.savings.ready, true);
  assert.ok(j.trend.length > 1);
});

test('fix --apply sets the savings mark', () => {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-apply-home-'));
  const f2 = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-apply-')));
  const r = spawnSync(process.execPath, [BIN, 'fix', '--apply', '--claude-dir', f2.claudeDir, '--codex-dir', f2.codexDir, '--since', 'all'], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', TOKRAY_HOME: h } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Marked today/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(h, '.tokray', 'state.json'), 'utf8')).marks.length, 1);
});

test('dollar output is labelled as API list price (#11)', () => {
  const r = run(dirs());
  assert.match(r.out, /at API list prices/);
  assert.match(r.out, /not what a subscription costs/);
});

test('--plan subscription reports shares of usage instead of dollars (#11)', () => {
  const r = run(['--plan', 'subscription', ...dirs()]);
  assert.equal(r.code, 0);
  assert.match(r.out, /Usage/);
  assert.match(r.out, /% of usage/);
  assert.doesNotMatch(r.out, /\$\d/);
  const j = JSON.parse(run(['scan', '--json', '--units', 'share', ...dirs()]).out);
  assert.equal(j.plan, 'subscription');
  assert.equal(j.currency.basis, 'share of usage');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-plan-')), 'c.svg');
  run(['wrapped', '--plan', 'subscription', '--out', out, ...dirs()]);
  assert.doesNotMatch(fs.readFileSync(out, 'utf8'), /\$\d/);
  assert.equal(run(['--plan', 'free-lunch', ...dirs()]).code, 1);
});

test('suggests --plan subscription when Claude Code uses a claude.ai login (#11)', () => {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-oauth-'));
  fs.writeFileSync(path.join(h, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'x@y.z' } }));
  const env = { ...process.env, NO_COLOR: '1', TOKRAY_HOME: h };
  delete env.ANTHROPIC_API_KEY;
  const r = spawnSync(process.execPath, [BIN, ...dirs()], { encoding: 'utf8', env });
  assert.match(r.stdout, /Add --plan subscription/);
});
