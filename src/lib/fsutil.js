import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

export function readText(p, fallback = null) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return fallback;
  }
}

export function writeFile(p, content) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

/** Recursively list files under dir that pass filter. Skips node_modules/.git and unreadable dirs. */
export function walk(dir, filter = () => true, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      walk(full, filter, out);
    } else if (e.isFile() && filter(full)) out.push(full);
  }
  return out;
}

/** Parse a JSONL file, skipping blank or corrupt lines (agents sometimes crash mid-write). */
export function readJsonl(file) {
  const text = readText(file, '');
  const rows = [];
  let bad = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      bad++;
    }
  }
  return { rows, bad };
}

export function homeDir() {
  return process.env.TOKRAY_HOME || os.homedir();
}

export function mtime(p) {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}
