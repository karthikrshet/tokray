import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokens, percent, table, bar, truncate, visibleLength } from '../src/lib/format.js';

test('tokens() formats compact counts', () => {
  assert.equal(tokens(950), '950');
  assert.equal(tokens(12_300), '12.3k');
  assert.equal(tokens(4_200_000), '4.20M');
  assert.equal(tokens(3_100_000_000), '3.10B');
  assert.equal(tokens(undefined), '0');
});

test('tokens() moves to the next unit instead of printing 1000 of the current one', () => {
  assert.equal(tokens(999), '999');
  assert.equal(tokens(999.6), '1.0k');
  assert.equal(tokens(999_949), '999.9k');
  assert.equal(tokens(999_950), '1.00M');
  assert.equal(tokens(999_999), '1.00M');
  assert.equal(tokens(999_994_999), '999.99M');
  assert.equal(tokens(999_995_000), '1.00B');
  assert.equal(tokens(-999_950), '-1.00M');
});

test('percent() handles non-finite input', () => {
  assert.equal(percent(0.384), '38%');
  assert.equal(percent(0.384, 1), '38.4%');
  assert.equal(percent(NaN), '0%');
});

test('table() pads columns and ignores ANSI codes', () => {
  const out = table(
    [
      ['a', '\x1b[31mred\x1b[0m'],
      ['long-cell', 'x'],
    ],
    ['k', 'v'],
  );
  const lines = out.split('\n');
  assert.equal(lines.length, 4);
  assert.ok(lines[2].startsWith('a          '));
  assert.equal(visibleLength('\x1b[31mred\x1b[0m'), 3);
});

test('table() returns empty string for no rows', () => {
  assert.equal(table([]), '');
});

test('bar() clamps to range', () => {
  assert.equal(bar(0.5, 4), '██░░');
  assert.equal(bar(2, 3), '███');
  assert.equal(bar(-1, 2), '░░');
});

test('truncate() adds ellipsis only when needed', () => {
  assert.equal(truncate('short', 10), 'short');
  assert.equal(truncate('abcdefghij', 5), 'abcd…');
});

test('FORCE_COLOR turns colors on without a TTY; NO_COLOR wins', async () => {
  const { c } = await import('../src/lib/format.js');
  const saved = { f: process.env.FORCE_COLOR, n: process.env.NO_COLOR };
  delete process.env.NO_COLOR;
  process.env.FORCE_COLOR = '1';
  assert.equal(c.red('x'), '\x1b[31mx\x1b[0m');
  process.env.NO_COLOR = '1';
  assert.equal(c.red('x'), 'x');
  process.env.FORCE_COLOR = saved.f ?? '';
  if (saved.f === undefined) delete process.env.FORCE_COLOR;
  if (saved.n === undefined) delete process.env.NO_COLOR;
  else process.env.NO_COLOR = saved.n;
});
