// List-price estimates in USD per million tokens: [input, output, cacheWrite, cacheRead].
// These are estimates for showing *where* money goes, not a billing statement.
// Override any entry with TOKRAY_PRICES=/path/prices.json, e.g. {"opus": [5, 25, 6.25, 0.5]}.
import fs from 'node:fs';

// Order matters: the first pattern that matches the model id wins.
export const DEFAULT_PRICES = [
  { key: 'opus', match: /opus-(4-[5-9]|[5-9])/, price: [5, 25, 6.25, 0.5], tier: 'premium' },
  { key: 'opus-legacy', match: /opus/, price: [15, 75, 18.75, 1.5], tier: 'premium' },
  { key: 'mythos', match: /mythos|fable/, price: [15, 75, 18.75, 1.5], tier: 'premium' },
  { key: 'sonnet', match: /sonnet/, price: [3, 15, 3.75, 0.3], tier: 'standard' },
  { key: 'haiku', match: /haiku-(4|[5-9])/, price: [1, 5, 1.25, 0.1], tier: 'small' },
  { key: 'haiku-legacy', match: /haiku/, price: [0.8, 4, 1, 0.08], tier: 'small' },
  { key: 'gpt-mini', match: /gpt-[\d.]+-(mini|nano)|o\d-mini/, price: [0.25, 2, 0, 0.025], tier: 'small' },
  { key: 'gpt', match: /gpt-5|codex/, price: [1.25, 10, 0, 0.125], tier: 'standard' },
  { key: 'o-series', match: /^o\d/, price: [2, 8, 0, 0.5], tier: 'premium' },
  { key: 'gemini-pro', match: /gemini-[\d.]+-pro/, price: [1.25, 10, 0, 0.31], tier: 'standard' },
  { key: 'gemini-flash', match: /gemini-[\d.]+-flash/, price: [0.3, 2.5, 0, 0.075], tier: 'small' },
];
export const FALLBACK = { key: 'default', price: [3, 15, 3.75, 0.3], tier: 'standard' };

let overrides = null;
function loadOverrides() {
  if (overrides) return overrides;
  overrides = {};
  const p = process.env.TOKRAY_PRICES;
  if (!p) return overrides;
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number' && n >= 0)) overrides[k] = v;
    }
  } catch (e) {
    throw new Error(`Could not read TOKRAY_PRICES (${p}): ${e.message}`);
  }
  return overrides;
}

/** Test hook: forget cached overrides so a changed env var is re-read. */
export function resetPriceOverrides() {
  overrides = null;
}

export function priceEntry(model) {
  const id = String(model || '').toLowerCase();
  const custom = loadOverrides();
  for (const [k, v] of Object.entries(custom)) {
    if (id.includes(k.toLowerCase())) return { key: k, price: v, tier: tierOf(id) };
  }
  const hit = DEFAULT_PRICES.find((p) => p.match.test(id));
  if (!hit) return { ...FALLBACK, price: custom.default || FALLBACK.price };
  return { key: hit.key, price: custom[hit.key] || hit.price, tier: hit.tier };
}

function tierOf(id) {
  return (DEFAULT_PRICES.find((p) => p.match.test(id)) || FALLBACK).tier;
}

export const priceFor = (model) => priceEntry(model).price;

/** Anthropic bills 1-hour cache writes at 2× the input price (5-minute writes at 1.25×). */
export const cacheWrite1hPrice = (model) => priceFor(model)[0] * 2;

/** USD cost of one call's usage. `cacheWrite1h` is the part of `cacheWrite` that went to the 1h cache. */
export function costOf(usage, model) {
  const [pi, po, pw, pr] = priceFor(model);
  const u = usage || {};
  const w1h = Math.min(u.cacheWrite1h || 0, u.cacheWrite || 0);
  const w5m = (u.cacheWrite || 0) - w1h;
  return ((u.input || 0) * pi + (u.output || 0) * po + w5m * pw + w1h * pi * 2 + (u.cacheRead || 0) * pr) / 1e6;
}

/** USD for re-sending `tokens` of context `times` more calls (cache reads), plus one cache write. */
export function carryCost(tokens, times, model) {
  const [, , pw, pr] = priceFor(model);
  const write = pw || priceFor(model)[0];
  return (tokens * write + tokens * Math.max(0, times) * pr) / 1e6;
}
