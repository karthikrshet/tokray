import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { measureTree, measureRef, compare, verdict, renderCiMarkdown, isTracked } from '../src/ci/context-budget.js';

function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-ci-'));
  const git = (...a) => execFileSync('git', a, { cwd: d, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  fs.writeFileSync(path.join(d, 'CLAUDE.md'), 'a'.repeat(4000));
  fs.writeFileSync(path.join(d, 'README.md'), 'not tracked');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  return { d, git };
}

test('isTracked matches agent instruction files only', () => {
  for (const f of ['CLAUDE.md', 'AGENTS.md', '.claude/rules/a.md', '.cursor/rules/x.mdc', '.github/copilot-instructions.md', 'GEMINI.md']) assert.ok(isTracked(f), f);
  for (const f of ['README.md', 'docs/CLAUDE.md', 'src/AGENTS.md.bak']) assert.ok(!isTracked(f), f);
});

test('measureTree and measureRef agree on an unchanged repo', () => {
  const { d } = repo();
  assert.deepEqual(measureTree(d), { 'CLAUDE.md': 1000 });
  assert.deepEqual(measureRef(d, 'HEAD'), { 'CLAUDE.md': 1000 });
});

test('compare reports added, changed and removed files', () => {
  const r = compare({ 'CLAUDE.md': 1000, 'GEMINI.md': 50 }, { 'CLAUDE.md': 1500, 'AGENTS.md': 100 });
  assert.equal(r.before, 1050);
  assert.equal(r.after, 1600);
  assert.deepEqual(
    r.rows.map((x) => [x.file, x.status]),
    [
      ['AGENTS.md', 'added'],
      ['CLAUDE.md', 'changed'],
      ['GEMINI.md', 'removed'],
    ],
  );
});

test('verdict enforces percentage, absolute and budget limits', () => {
  const r = compare({ a: 1000 }, { a: 1200 });
  assert.equal(verdict(r, { maxIncrease: '10%' }).pass, false);
  assert.equal(verdict(r, { maxIncrease: '25%' }).pass, true);
  assert.equal(verdict(r, { maxIncrease: '100' }).pass, false);
  assert.equal(verdict(r, { maxIncrease: '500' }).pass, true);
  assert.equal(verdict(r, { maxIncrease: '50%', budget: 1100 }).pass, false);
  assert.throws(() => verdict(r, { maxIncrease: 'lots' }), /Invalid --max-increase/);
});

test('verdict on a brand-new file uses the absolute limit only', () => {
  const r = compare({}, { 'CLAUDE.md': 300 });
  assert.equal(verdict(r, { maxIncrease: '10%' }).pass, true);
  assert.equal(verdict(r, { maxIncrease: '100' }).pass, false);
});

test('end to end: growing CLAUDE.md fails against the base commit', () => {
  const { d } = repo();
  fs.writeFileSync(path.join(d, 'CLAUDE.md'), 'a'.repeat(6000));
  const r = compare(measureRef(d, 'HEAD'), measureTree(d));
  const v = verdict(r);
  assert.equal(v.pass, false);
  const md = renderCiMarkdown(r, v);
  assert.match(md, /❌/);
  assert.match(md, /`CLAUDE.md` \(changed\) \| 1,000 \| 1,500 \| \+500/);
  assert.match(md, /\/month/);
});

test('measureRef explains a missing ref', () => {
  const { d } = repo();
  assert.throws(() => measureRef(d, 'origin/nope'), /fetch-depth: 0/);
});

test('markdown for an unchanged repo says so', () => {
  const r = compare({ a: 1 }, { a: 1 });
  const md = renderCiMarkdown(r, verdict(r));
  assert.match(md, /✅ Within budget/);
  assert.match(md, /no instruction files changed/);
});
