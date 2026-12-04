import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { analyze } from '../src/analyze.js';
import { planFixes, applyDenyRules, denyRuleFor } from '../src/fix/index.js';

let fx;
let report;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-f-')));
  report = analyze(loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions);
});

test('denyRuleFor builds project-relative rules', () => {
  assert.equal(denyRuleFor('/p/package-lock.json', '/p'), 'Read(./package-lock.json)');
  assert.equal(denyRuleFor('/p/web/node_modules/x/y.js', '/p'), 'Read(./web/node_modules/**)');
  assert.equal(denyRuleFor('/p/dist/app.min.js', '/p'), 'Read(./dist/**)');
  assert.equal(denyRuleFor('/elsewhere/a.js', '/p'), null);
  assert.equal(denyRuleFor('/p/a.js', ''), null);
});

test('planFixes groups auto rules per project and collapses advice', () => {
  const plan = planFixes(report);
  assert.equal(plan.auto.length, 1);
  assert.deepEqual(plan.auto[0].rules, ['Read(./package-lock.json)']);
  assert.ok(plan.auto[0].file.endsWith(path.join('.claude', 'settings.json')));
  assert.ok(plan.manual.length >= 4);
  const fixes = plan.manual.map((m) => m.fix);
  assert.equal(new Set(fixes).size, fixes.length);
});

test('planFixes filters by project', () => {
  const plan = planFixes(report, { project: 'nothing-matches' });
  assert.equal(plan.auto.length, 0);
  assert.equal(plan.manual.length, 0);
});

test('applyDenyRules creates settings and is idempotent', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-s-')), '.claude', 'settings.json');
  const r1 = applyDenyRules(file, ['Read(./dist/**)']);
  assert.deepEqual(r1.added, ['Read(./dist/**)']);
  assert.equal(r1.backup, null);
  const r2 = applyDenyRules(file, ['Read(./dist/**)']);
  assert.deepEqual(r2.added, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).permissions.deny, ['Read(./dist/**)']);
});

test('applyDenyRules keeps existing settings and writes a backup', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-s-'));
  const file = path.join(dir, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ model: 'sonnet', permissions: { allow: ['Bash(npm test)'], deny: ['Read(./.env)'] } }));
  const r = applyDenyRules(file, ['Read(./yarn.lock)']);
  assert.equal(r.ok, true);
  assert.ok(fs.existsSync(r.backup));
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(s.model, 'sonnet');
  assert.deepEqual(s.permissions.allow, ['Bash(npm test)']);
  assert.deepEqual(s.permissions.deny, ['Read(./.env)', 'Read(./yarn.lock)']);
});

test('applyDenyRules never overwrites invalid JSON', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-s-')), 'settings.json');
  fs.writeFileSync(file, '{ broken');
  const r = applyDenyRules(file, ['Read(./x)']);
  assert.equal(r.ok, false);
  assert.match(r.error, /left untouched/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ broken');
});

test('denyRuleFor works with Windows-style paths', () => {
  assert.equal(denyRuleFor('C:\\code\\shop\\dist\\app.js', 'C:\\code\\shop'), 'Read(./dist/**)');
});
