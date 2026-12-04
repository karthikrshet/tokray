#!/usr/bin/env node
// `npm run demo`: builds sample transcripts in a temp folder and runs tokray on them,
// so you can see every report without having any agent history yourself.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFixtures } from '../tests/fixtures/build.js';
import { main } from '../src/cli.js';
import { addMark } from '../src/lib/state.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tokray-demo-'));
process.env.TOKRAY_HOME = root; // don't read your real ~/.claude/CLAUDE.md
const fx = buildFixtures(root, { history: true });
addMark({ note: 'tokray fix --apply', at: fx.markAt });
const extra = process.argv.slice(2);
const code = await main([...(extra.length ? extra : ['scan']), '--claude-dir', fx.claudeDir, '--codex-dir', fx.codexDir, '--gemini-dir', fx.geminiDir, '--opencode-dir', fx.opencodeDir, '--since', 'all']);
process.exitCode = code || 0;
