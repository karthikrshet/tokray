import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateTokens, contentText } from '../src/lib/tokens.js';

test('estimateTokens rounds up chars/4', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('abcde'), 2);
  assert.equal(estimateTokens(null), 0);
  assert.equal(estimateTokens({ a: 1 }), 2);
});

test('contentText flattens nested content blocks', () => {
  const c = [{ type: 'text', text: 'hello' }, { type: 'tool_result', content: [{ type: 'text', text: 'world' }] }];
  assert.equal(contentText(c), 'hello\nworld');
  assert.equal(contentText('plain'), 'plain');
  assert.equal(contentText(undefined), '');
});

test('images count as a fixed-size block', () => {
  assert.ok(estimateTokens(contentText({ type: 'image' })) >= 1000);
});
