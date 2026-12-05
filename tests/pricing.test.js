import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { priceEntry, priceFor, costOf, carryCost, resetPriceOverrides } from '../src/lib/pricing.js';

afterEach(() => {
  delete process.env.TOKRAY_PRICES;
  resetPriceOverrides();
});

test('current Opus models use the lower Opus 4.5+ price', () => {
  assert.deepEqual(priceFor('claude-opus-4-5-20251101'), [5, 25, 6.25, 0.5]);
  assert.deepEqual(priceFor('claude-opus-5-5'), [5, 25, 6.25, 0.5]);
});

test('older Opus models keep legacy pricing', () => {
  assert.deepEqual(priceFor('claude-opus-4-1-20250805'), [15, 75, 18.75, 1.5]);
  assert.equal(priceEntry('claude-opus-4-20250514').key, 'opus-legacy');
});

test('model families resolve to tiers', () => {
  assert.equal(priceEntry('claude-sonnet-4-5').tier, 'standard');
  assert.equal(priceEntry('claude-haiku-4-5').tier, 'small');
  assert.equal(priceEntry('gpt-5-codex').key, 'gpt');
  assert.equal(priceEntry('gpt-5-mini').key, 'gpt-mini');
  assert.equal(priceEntry('something-new').key, 'default');
});

test('costOf sums all four token kinds', () => {
  const usd = costOf({ input: 1e6, output: 1e6, cacheWrite: 1e6, cacheRead: 1e6 }, 'claude-sonnet-4-5');
  assert.equal(usd, 3 + 15 + 3.75 + 0.3);
  assert.equal(costOf(null, 'sonnet'), 0);
});

test('carryCost charges one write plus repeated reads', () => {
  const usd = carryCost(1e6, 10, 'claude-sonnet-4-5');
  assert.equal(Number(usd.toFixed(4)), 3.75 + 3);
});

test('carryCost falls back to input price when a provider has no cache-write price', () => {
  const usd = carryCost(1e6, 0, 'gpt-5');
  assert.equal(usd, 1.25);
});

test('TOKRAY_PRICES overrides a family', () => {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-')), 'prices.json');
  fs.writeFileSync(p, JSON.stringify({ sonnet: [1, 2, 3, 4], bad: [1] }));
  process.env.TOKRAY_PRICES = p;
  resetPriceOverrides();
  assert.deepEqual(priceFor('claude-sonnet-4-5'), [1, 2, 3, 4]);
});

test('broken TOKRAY_PRICES file gives a clear error', () => {
  process.env.TOKRAY_PRICES = '/definitely/missing.json';
  resetPriceOverrides();
  assert.throws(() => priceFor('x'), /TOKRAY_PRICES/);
});

test('1-hour cache writes are priced at 2× input (#10)', () => {
  const m = 'claude-sonnet-4-5';
  const fiveMin = costOf({ cacheWrite: 1e6 }, m);
  const oneHour = costOf({ cacheWrite: 1e6, cacheWrite1h: 1e6 }, m);
  const mixed = costOf({ cacheWrite: 1e6, cacheWrite1h: 4e5 }, m);
  assert.equal(fiveMin, 3.75);
  assert.equal(oneHour, 6);
  assert.equal(Number(mixed.toFixed(4)), 0.6 * 3.75 + 0.4 * 6);
  assert.equal(costOf({ cacheWrite: 10, cacheWrite1h: 99 }, m), costOf({ cacheWrite: 10, cacheWrite1h: 10 }, m));
});
