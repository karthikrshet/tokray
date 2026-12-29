import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { analyze } from '../src/analyze.js';
import { makeMoney } from '../src/lib/currency.js';
import { renderTerminal } from '../src/report/terminal.js';
import { renderMarkdown } from '../src/report/markdown.js';
import { renderJson, SCHEMA_VERSION } from '../src/report/json.js';
import { renderCard, shareText, headline } from '../src/wrapped/card.js';
import { dateRange, shortDate } from '../src/report/shared.js';

let report;
const money = makeMoney();
before(() => {
  process.env.NO_COLOR = '1';
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  const fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-r-')));
  report = analyze(loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions);
});

test('terminal report shows spend, waste, grade and fixes', () => {
  const out = renderTerminal(report, { money });
  assert.match(out, /tokray/);
  assert.match(out, /Spent/);
  assert.match(out, /Grade [A-F]/);
  assert.match(out, /Where it leaked/);
  assert.match(out, /Fix:/);
  assert.match(out, /Claude Code, Codex CLI/);
  assert.ok(!/\x1b\[/.test(out), 'no ANSI codes with NO_COLOR');
});

test('terminal report respects --limit and handles empty input', () => {
  const out = renderTerminal(report, { money, limit: 1 });
  assert.match(out, /Top fixes \(1 of \d+\)/);
  assert.match(renderTerminal(analyze([]), { money }), /No agent usage found/);
});

test('markdown report has tables and escapes pipes', () => {
  const md = renderMarkdown(report, { money });
  assert.match(md, /^## 🩻 tokray report/);
  assert.match(md, /\| Spent \(API list price\) \| Wasted \|/);
  assert.match(md, /### Top fixes/);
  const r2 = { ...report, findings: [{ ...report.findings[0], title: 'a|b' }] };
  assert.match(renderMarkdown(r2, { money }), /a\\\|b/);
});

test('json report is versioned and parseable', () => {
  const j = JSON.parse(renderJson(report, { money: makeMoney({ currency: 'inr' }) }));
  assert.equal(j.schemaVersion, SCHEMA_VERSION);
  assert.equal(j.currency.code, 'inr');
  assert.equal(j.currency.approximate, true);
  assert.equal(j.findings.length, report.findings.length);
});

test('wrapped card is valid-looking SVG with escaped text', () => {
  const svg = renderCard(report, { money, handle: '@me & <you>' });
  assert.match(svg, /^<svg[^>]+width="1200" height="630"/);
  assert.match(svg, /tokray wrapped/);
  assert.match(svg, /@me &amp; &lt;you&gt;/);
  assert.ok(!svg.includes('<you>'));
  assert.equal((svg.match(/xmlns=/g) || []).length, 1);
  assert.equal((svg.match(/<svg/g) || []).length, (svg.match(/<\/svg>/g) || []).length);
});

test('headline and share text adapt to the result', () => {
  assert.match(headline(report), /% of my AI agent spend was waste/);
  assert.equal(headline(analyze([])), 'No agent sessions found yet');
  assert.match(shareText(report, { money }), /npx github:karthikrshet\/tokray/);
  assert.match(shareText(analyze([]), { money }), /tokray/);
});

test('date helpers', () => {
  assert.equal(shortDate(Date.UTC(2026, 10, 20)), 'Nov 20');
  assert.equal(shortDate(0), '?');
  assert.equal(dateRange({ from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 10, 20) }), 'Nov 1 → Nov 20');
  assert.equal(dateRange(null), 'no dates');
});
