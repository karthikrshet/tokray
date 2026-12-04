// Short, simple sessions on a premium model that a cheaper model would handle fine.
import { costOf, priceEntry } from '../lib/pricing.js';
import { severity, sessionRef, sum } from './util.js';

export const id = 'model-overkill';
export const title = 'Premium model on simple tasks';
export const description = 'Short sessions with little output and few tools that ran on a premium model.';

const CHEAPER = { 'claude-code': 'claude-sonnet-4-5', codex: 'gpt-5-mini', 'gemini-cli': 'gemini-2.5-flash' };

export function detect(sessions, ctx) {
  const { overkillMaxOutput, overkillMaxTools, overkillMaxCalls } = ctx.thresholds;
  const findings = [];
  for (const s of sessions) {
    const main = s.calls.filter((c) => !c.sidechain);
    if (!main.length || main.length > overkillMaxCalls) continue;
    if (!main.every((c) => priceEntry(c.model).tier === 'premium')) continue;
    const output = sum(main, (c) => c.output);
    if (output > overkillMaxOutput || s.tools.length > overkillMaxTools) continue;
    const cheaper = CHEAPER[s.agent] || (/claude|opus/.test(main[0].model) ? 'claude-sonnet-4-5' : 'gpt-5-mini');
    const actual = sum(main, (c) => costOf(c, c.model));
    const alt = sum(main, (c) => costOf(c, cheaper));
    const usd = actual - alt;
    if (usd <= 0) continue;
    findings.push({
      detector: id,
      severity: severity(usd) === 'high' ? 'medium' : 'low',
      title: `Quick ${main.length}-call session ran on ${main[0].model}`,
      wastedUsd: usd,
      wastedTokens: 0,
      session: sessionRef(s),
      evidence: [`${output.toLocaleString('en-US')} output tokens, ${s.tools.length} tool call(s)`, `≈${((usd / actual) * 100).toFixed(0)}% cheaper on ${cheaper}`],
      fix: s.agent === 'codex' ? 'Use a smaller model for quick questions (codex -m <model>), and save the premium model for real coding work.' : 'Switch with /model sonnet (or haiku) for quick questions and lookups; keep Opus for hard multi-step work.',
      meta: { model: main[0].model, cheaper },
    });
  }
  return findings;
}
