#!/usr/bin/env node
// Syntax-checks every JS file without installing a linter (the project has zero dependencies).
import { execFileSync } from 'node:child_process';
import { walk } from '../src/lib/fsutil.js';

const files = ['bin', 'src', 'scripts', 'tests'].flatMap((d) => walk(d, (p) => p.endsWith('.js')));
let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    failed++;
    console.error(`✖ ${f}\n${e.stderr}`);
  }
}
console.log(`${failed ? '✖' : '✔'} syntax check: ${files.length - failed}/${files.length} files OK`);
process.exitCode = failed ? 1 : 0;
