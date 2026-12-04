#!/usr/bin/env node
// Runs every tests/**/*.test.js with node:test. Passing explicit files works on Node 18–24
// (directory and glob arguments behave differently across those versions).
import { spawnSync } from 'node:child_process';
import { walk } from '../src/lib/fsutil.js';

const files = walk('tests', (p) => p.endsWith('.test.js')).sort();
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exitCode = r.status ?? 1;
