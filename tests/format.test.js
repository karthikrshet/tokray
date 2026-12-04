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
