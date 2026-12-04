import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { walk, readJsonl, readText, writeFile, exists } from '../src/lib/fsutil.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-fs-'));

test('walk finds nested files and skips node_modules', () => {
  const d = tmp();
  writeFile(path.join(d, 'a', 'b', 'x.jsonl'), '');
  writeFile(path.join(d, 'node_modules', 'y.jsonl'), '');
  writeFile(path.join(d, 'z.txt'), '');
  const found = walk(d, (p) => p.endsWith('.jsonl')).map((p) => path.relative(d, p));
  assert.deepEqual(found, [path.join('a', 'b', 'x.jsonl')]);
});

test('walk on a missing directory returns nothing', () => {
  assert.deepEqual(walk('/no/such/dir'), []);
});

test('readJsonl skips blank and corrupt lines', () => {
  const f = path.join(tmp(), 's.jsonl');
  fs.writeFileSync(f, '{"a":1}\n\nnot json\n{"b":2}\n{"trunc');
  const { rows, bad } = readJsonl(f);
  assert.deepEqual(rows, [{ a: 1 }, { b: 2 }]);
  assert.equal(bad, 2);
});

test('readText falls back and exists reports correctly', () => {
  assert.equal(readText('/no/such/file', 'fb'), 'fb');
  assert.equal(exists('/no/such/file'), false);
  assert.equal(exists(os.tmpdir()), true);
});
