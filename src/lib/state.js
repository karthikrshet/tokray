// Tiny local state file (~/.tokray/state.json) that remembers WHEN you changed something, so tokray
// can show before/after savings. It stores timestamps, a project folder and a short note: never
// prompts, code or transcript content.
import fs from 'node:fs';
import path from 'node:path';
import { homeDir, readText } from './fsutil.js';

export const stateFile = () => path.join(homeDir(), '.tokray', 'state.json');

export function readState() {
  const text = readText(stateFile());
  if (!text) return { marks: [] };
  try {
    const s = JSON.parse(text);
    return { marks: Array.isArray(s.marks) ? s.marks.filter((m) => m && Number.isFinite(m.at)) : [] };
  } catch {
    return { marks: [] };
  }
}

/** Record a change ("applied fixes", "trimmed CLAUDE.md"). Returns the new mark. */
export function addMark({ note = 'change', project = '', at = Date.now() } = {}) {
  const state = readState();
  const mark = { at, note: String(note).slice(0, 120), project: String(project || '') };
  state.marks.push(mark);
  state.marks.sort((a, b) => a.at - b.at);
  const file = stateFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2) + '\n');
  return mark;
}

export function latestMark(state = readState()) {
  return state.marks.length ? state.marks[state.marks.length - 1] : null;
}
