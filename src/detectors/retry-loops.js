// Agents stuck repeating the same tool call, or failing over and over.
import { carryCost, costOf } from '../lib/pricing.js';
import { callsCarrying, modelAt } from '../session.js';
import { severity, sessionRef, sum } from './util.js';

export const id = 'retry-loops';
export const title = 'Retry loops and error streaks';
export const description = 'The same tool call repeated many times, or several failing tool calls in a row.';

export function detect(sessions, ctx) {
  const { retryMin, errorStreakMin } = ctx.thresholds;
  const findings = [];
  for (const s of sessions) {
    const loopTools = new Set();
    // 1. identical calls (same tool + same input)
    const groups = new Map();
    for (const t of s.tools) {
      if (t.kind === 'read') continue; // handled by repeated-reads
      const key = `${t.name}\u0000${stable(t.input)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    for (const list of groups.values()) {
      if (list.length < retryMin) continue;
      const repeats = list.slice(1).filter((t) => !ctx.claimed.has(t));
      const usd = cost(s, repeats);
      repeats.forEach((t) => {
        ctx.claimed.add(t);
        loopTools.add(t);
      });
      const failed = list.filter((t) => t.isError).length;
      findings.push({
        detector: id,
        severity: severity(usd),
        title: `${describe(list[0])} ran ${list.length}× with identical input${failed ? ` (${failed} failed)` : ''}`,
        wastedUsd: usd,
        wastedTokens: sum(repeats, (t) => t.resultTokens * (1 + callsCarrying(s, t.callIndex))),
        session: sessionRef(s),
        evidence: list.map((t) => `call #${t.callIndex + 1}${t.isError ? ' ✗ failed' : ''}`),
        fix: failed
          ? 'Add a rule: "After 2 failures of the same command, stop and explain the error before retrying." Fix the root cause (missing env, wrong cwd) instead of re-running.'
          : 'The result did not change between runs. Reuse the earlier output instead of running it again.',
        meta: { tool: list[0].name, count: list.length, failed },
      });
    }
    // 2. error streaks not already explained by an identical-call loop
    let streak = [];
    const flush = () => {
      const fresh = streak.filter((t) => !loopTools.has(t));
      if (streak.length >= errorStreakMin && fresh.length >= errorStreakMin) {
        const usd = cost(s, fresh) + sum(fresh, (t) => costOf(s.calls[t.callIndex] || {}, modelAt(s, t.callIndex)));
        fresh.forEach((t) => ctx.claimed.add(t));
        findings.push({
          detector: id,
          severity: severity(usd),
          title: `${streak.length} failing tool calls in a row`,
          wastedUsd: usd,
          wastedTokens: sum(fresh, (t) => t.resultTokens),
          session: sessionRef(s),
          evidence: streak.map((t) => `${describe(t)} ✗ (call #${t.callIndex + 1})`),
          fix: 'The agent was guessing. Give it the missing context (env setup, test command, file layout) in your instructions file, or interrupt early.',
          meta: { count: streak.length },
        });
      }
      streak = [];
    };
    for (const t of s.tools) {
      if (t.isError) streak.push(t);
      else flush();
    }
    flush();
  }
  return findings;
}

function cost(s, tools) {
  return sum(tools, (t) => carryCost(t.resultTokens, callsCarrying(s, t.callIndex), modelAt(s, t.callIndex)));
}

function describe(t) {
  if (t.kind === 'shell') return `\`${String(t.target).slice(0, 40)}\``;
  return t.name;
}

function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  return `{${Object.keys(v)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
    .join(',')}}`;
}
