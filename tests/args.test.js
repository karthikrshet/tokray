import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, parseSince } from '../src/lib/args.js';

test('parseArgs reads commands, values and booleans', () => {
  const a = parseArgs(['scan', '--since', '7d', '--json', '--claude-dir=/tmp/x', '-o', 'card.svg']);
  assert.deepEqual(a._, ['scan']);
  assert.equal(a.since, '7d');
  assert.equal(a.json, true);
  assert.equal(a.claudeDir, '/tmp/x');
  assert.equal(a.out, 'card.svg');
});

test('parseArgs does not swallow positionals after boolean flags', () => {
  const a = parseArgs(['--apply', 'fix']);
  assert.equal(a.apply, true);
  assert.deepEqual(a._, ['fix']);
});

test('parseArgs supports --no-x negation and -- passthrough', () => {
  const a = parseArgs(['--no-cache', '--', '--literal']);
  assert.equal(a.cache, false);
  assert.deepEqual(a._, ['--literal']);
});

test('parseSince understands relative units', () => {
  const now = Date.UTC(2026, 11, 4);
  assert.equal(parseSince('1d', now), now - 86400e3);
  assert.equal(parseSince('2w', now), now - 2 * 604800e3);
  assert.equal(parseSince('12h', now), now - 12 * 3600e3);
  assert.equal(parseSince('all', now), 0);
  assert.equal(parseSince(undefined, now), now - 30 * 86400e3);
});

test('parseSince accepts dates and rejects junk', () => {
  assert.equal(parseSince('2026-11-01'), Date.parse('2026-11-01'));
  assert.throws(() => parseSince('yesterday-ish'), /Invalid --since/);
});

test('parseSince asks for a unit on a bare number instead of reading it as a year', () => {
  // Date.parse('7') is 2001-07-01, so `--since 7` used to scan everything since 2001.
  for (const s of ['7', '30', '90']) {
    assert.throws(() => parseSince(s), new RegExp(`Add a unit, like ${s}d`));
  }
  // A four-digit year is still a date.
  assert.equal(parseSince('2026'), Date.parse('2026'));
});
