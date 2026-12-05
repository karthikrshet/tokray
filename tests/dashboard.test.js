import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from './fixtures/build.js';
import { loadSessions } from '../src/parsers/index.js';
import { analyze } from '../src/analyze.js';
import { makeMoney } from '../src/lib/currency.js';
import { renderDashboard, safeJson } from '../src/dashboard/html.js';
import { ICONS } from '../src/wrapped/icons.js';
import { renderCard } from '../src/wrapped/card.js';

let report;
before(() => {
  process.env.TOKRAY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-home-'));
  const fx = buildFixtures(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-db-')));
  report = analyze(loadSessions({ claudeDir: fx.claudeDir, codexDir: fx.codexDir }).sessions);
});

test('safeJson cannot break out of a script tag', () => {
  const s = safeJson({ x: '</script><script>alert(1)</script>', y: '<!--' });
  assert.ok(!s.includes('</script>'));
  assert.ok(!s.includes('<!--'));
  assert.deepEqual(JSON.parse(s), { x: '</script><script>alert(1)</script>', y: '<!--' });
});

test('dashboard is one offline html file with the report embedded', () => {
  const html = renderDashboard(report, { money: makeMoney({ currency: 'inr' }), shareText: 'hi', version: '9.9.9' });
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'none'/);
  assert.ok(!/<script[^>]+src=/.test(html), 'no external scripts');
  assert.ok(!/<link[^>]+rel="stylesheet"/.test(html), 'no external styles');
  const json = /<script type="application\/json" id="tokray-data">([\s\S]*?)<\/script>/.exec(html)[1];
  const data = JSON.parse(json);
  assert.equal(data.version, '9.9.9');
  assert.equal(data.report.currency.code, 'inr');
  assert.equal(data.report.currency.symbol, '₹');
  assert.equal(data.report.findings.length, report.findings.length);
  assert.match(html, /Built with Saarthi/);
});

test('project names with html cannot inject markup', () => {
  const evil = { ...report, findings: [{ ...report.findings[0], title: '</script><img src=x onerror=alert(1)>' }] };
  const html = renderDashboard(evil, { money: makeMoney() });
  assert.ok(!html.includes('<img src=x'));
});

test('card icons come from react-icons and render white/orange', () => {
  for (const name of ['scan', 'wallet', 'flame', 'database', 'layers', 'terminal']) {
    assert.ok(ICONS[name], name);
    assert.match(ICONS[name].body, /<(path|rect|circle|line|polyline|ellipse)/);
  }
  const svg = renderCard(report, { money: makeMoney() });
  assert.match(svg, /#f97316/);
  assert.match(svg, /stop-color="#fff7ed"/);
  assert.match(svg, /stroke="#ea580c"/);
});

test('dashboard data carries share mode for subscription users (#11)', async () => {
  const { makeShare } = await import('../src/lib/currency.js');
  const html = renderDashboard(report, { money: makeShare(report.totals.usd) });
  const data = JSON.parse(/<script type="application\/json" id="tokray-data">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(data.report.currency.share, true);
  assert.ok(data.report.currency.total > 0);
});
