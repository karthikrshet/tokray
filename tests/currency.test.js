import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMoney } from '../src/lib/currency.js';

test('usd is the default and exact', () => {
  const m = makeMoney();
  assert.equal(m.fmt(1.234), '$1.23');
  assert.equal(m.fmt(1234.5), '$1,235');
  assert.equal(m.approx, false);
});

test('inr uses the built-in rate and marks it approximate', () => {
  const m = makeMoney({ currency: 'INR' });
  assert.equal(m.fmt(10), '≈₹880.0');
  assert.equal(m.approx, true);
});

test('an explicit rate removes the approximate marker', () => {
  const m = makeMoney({ currency: 'inr', rate: '90' });
  assert.equal(m.fmt(100), '₹9,000');
});

test('unknown currency without a rate throws a helpful error', () => {
  assert.throws(() => makeMoney({ currency: 'xyz' }), /--rate/);
  assert.equal(makeMoney({ currency: 'xyz', rate: 2 }).fmt(1), 'XYZ 2.00');
});
