// Turns sessions + findings into one report object. Every output format renders from this.
import { costOf } from './lib/pricing.js';
import { runDetectors, DETECTORS } from './detectors/index.js';

export const GRADES = [
  { max: 0.1, grade: 'A', label: 'Lean' },
  { max: 0.2, grade: 'B', label: 'Tidy' },
  { max: 0.3, grade: 'C', label: 'Leaky' },
  { max: 0.45, grade: 'D', label: 'Wasteful' },
  { max: Infinity, grade: 'F', label: 'On fire' },
];

export function gradeFor(wastePct) {
  return GRADES.find((g) => wastePct < g.max) || GRADES.at(-1);
}

export function analyze(sessions, opts = {}) {
  const totals = { usd: 0, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, calls: 0, sessions: sessions.length, tools: 0 };
  const byAgent = new Map();
  const byModel = new Map();
  const byProject = new Map();
  const perSession = [];

  for (const s of sessions) {
    let sUsd = 0;
    for (const c of s.calls) {
      const usd = costOf(c, c.model);
      sUsd += usd;
      totals.input += c.input;
      totals.output += c.output;
      totals.cacheWrite += c.cacheWrite;
      totals.cacheRead += c.cacheRead;
      totals.calls++;
      bump(byModel, c.model, usd, 1);
    }
    totals.tools += s.tools.length;
    totals.usd += sUsd;
    bump(byAgent, s.agent, sUsd, s.calls.length);
    bump(byProject, s.project || 'unknown', sUsd, s.calls.length);
    perSession.push({ id: s.id, agent: s.agent, project: s.project, start: s.start, end: s.end, calls: s.calls.length, tools: s.tools.length, usd: sUsd });
  }

  const findings = runDetectors(sessions, opts);
  const rawWaste = findings.reduce((t, f) => t + f.wastedUsd, 0);
  // Findings are estimates and can overlap a little; never claim more than 90% of spend is waste.
  const wasteUsd = Math.min(rawWaste, totals.usd * 0.9);
  const wastePct = totals.usd > 0 ? wasteUsd / totals.usd : 0;
  const cacheHitRate = totals.cacheRead / Math.max(1, totals.cacheRead + totals.cacheWrite + totals.input);

  const byDetector = DETECTORS.map((d) => {
    const fs = findings.filter((f) => f.detector === d.id);
    return { id: d.id, title: d.title, count: fs.length, usd: fs.reduce((t, f) => t + f.wastedUsd, 0) };
  }).sort((a, b) => b.usd - a.usd);

  const starts = sessions.map((s) => s.start).filter(Boolean);
  const ends = sessions.map((s) => s.end).filter(Boolean);
  return {
    tool: 'tokray',
    generatedAt: new Date(opts.now || Date.now()).toISOString(),
    range: { from: starts.length ? Math.min(...starts) : 0, to: ends.length ? Math.max(...ends) : 0 },
    totals: { ...totals, cacheHitRate },
    waste: { usd: wasteUsd, pct: wastePct, ...gradeFor(wastePct) },
    byAgent: sorted(byAgent),
    byModel: sorted(byModel),
    byProject: sorted(byProject),
    byDetector,
    topLeak: byDetector.find((d) => d.usd > 0) || null,
    sessions: perSession.sort((a, b) => b.usd - a.usd),
    findings,
  };
}

function bump(map, key, usd, calls) {
  const v = map.get(key) || { key, usd: 0, calls: 0 };
  v.usd += usd;
  v.calls += calls;
  map.set(key, v);
}

const sorted = (map) => [...map.values()].sort((a, b) => b.usd - a.usd);
