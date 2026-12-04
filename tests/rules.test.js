import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rulesBlock } from '../src/fix/rules.js';
import { estimateTokens } from '../src/lib/tokens.js';

test('rulesBlock only includes rules for detected problems', () => {
  const block = rulesBlock([{ detector: 'retry-loops' }, { detector: 'retry-loops' }]);
  assert.match(block, /^## Token hygiene/);
  assert.equal(block.split('\n').filter((l) => l.startsWith('- ')).length, 1);
  assert.match(block, /fails twice/);
});

test('rulesBlock is empty when nothing applies', () => {
  assert.equal(rulesBlock([]), '');
  assert.equal(rulesBlock([{ detector: 'model-overkill' }]), '');
});

test('the full block stays cheap to load on every call', () => {
  const all = rulesBlock(['repeated-reads', 'oversized-output', 'retry-loops', 'cache-breaks'].map((detector) => ({ detector })));
  assert.ok(estimateTokens(all) < 150, `block is ${estimateTokens(all)} tokens`);
});
