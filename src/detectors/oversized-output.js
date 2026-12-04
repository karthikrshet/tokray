// One tool result so large it bloats every later call in the session.
import { carryCost } from '../lib/pricing.js';
import { callsCarrying, modelAt } from '../session.js';
import { severity, sessionRef, shortPath, isGenerated } from './util.js';

export const id = 'oversized-output';
export const title = 'Oversized tool outputs';
export const description = 'Single tool results above the threshold. They are re-sent on every later call until compaction.';

export function detect(sessions, ctx) {
  const { oversizedTokens, keepTokens } = ctx.thresholds;
  const findings = [];
  for (const s of sessions) {
    for (const t of s.tools) {
      if (t.resultTokens < oversizedTokens || ctx.claimed.has(t)) continue;
      const excess = t.resultTokens - keepTokens;
      const carry = callsCarrying(s, t.callIndex);
      const usd = carryCost(excess, carry, modelAt(s, t.callIndex));
      ctx.claimed.add(t);
      const what = label(t, s.cwd);
      const generated = t.kind === 'read' && isGenerated(t.target);
      findings.push({
        detector: id,
        severity: severity(usd),
        title: `${what} returned ${t.resultTokens.toLocaleString('en-US')} tokens`,
        wastedUsd: usd,
        wastedTokens: excess * (1 + carry),
        session: sessionRef(s),
        evidence: [`call #${t.callIndex + 1}, carried by ${carry} later call(s)`],
        fix: fixFor(t, generated),
        fixId: generated ? 'deny-read' : undefined,
        meta: { tool: t.name, kind: t.kind, target: t.target, tokens: t.resultTokens, generated },
      });
    }
  }
  return findings;
}

function label(t, cwd) {
  if (t.kind === 'read') return `Read ${shortPath(t.target, cwd)}`;
  if (t.kind === 'shell') return `\`${String(t.target).slice(0, 50)}\``;
  if (t.kind === 'mcp') return t.name.replace(/^mcp__/, 'MCP ').replace(/__/g, ' → ');
  return t.name;
}

function fixFor(t, generated) {
  if (generated) return `This is a generated/vendored file. Block it: tokray fix --apply adds a Read deny rule so agents never load it.`;
  if (t.kind === 'read') return 'Read a line range (offset/limit) or Grep for the symbol instead of loading the whole file.';
  if (t.kind === 'shell') return 'Trim command output: pipe through `| tail -n 50`, use --quiet/--silent flags, or write logs to a file and grep it.';
  if (t.kind === 'mcp') return 'Ask the MCP tool for fewer fields or a smaller page size.';
  if (t.kind === 'search') return 'Narrow the search: add a path or file-type filter, or use files-only output.';
  return 'Ask for a smaller result, or summarize it in a subagent so only the summary enters the main context.';
}
