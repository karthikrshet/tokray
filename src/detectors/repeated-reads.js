// The same file read again without being changed in between: the agent already had it in context.
import { carryCost } from '../lib/pricing.js';
import { callsCarrying, modelAt } from '../session.js';
import { severity, sessionRef, shortPath } from './util.js';

export const id = 'repeated-reads';
export const title = 'Repeated file reads';
export const description = 'Files read more than once with no edit in between. The first copy was still in context.';

export function detect(sessions, ctx) {
  const findings = [];
  for (const s of sessions) {
    const byTarget = new Map();
    for (const t of s.tools) {
      if (!t.target || (t.kind !== 'read' && t.kind !== 'edit')) continue;
      const st = byTarget.get(t.target) || { lastRead: null, dups: [] };
      byTarget.set(t.target, st);
      if (t.kind === 'edit') {
        st.lastRead = null; // file changed: the next read is legitimate
        continue;
      }
      const prev = st.lastRead;
      if (prev && !compactedBetween(s, prev.callIndex, t.callIndex) && !partial(t, prev)) st.dups.push(t);
      else st.lastRead = t;
    }
    for (const [target, st] of byTarget) {
      if (!st.dups.length) continue;
      let usd = 0;
      let tokens = 0;
      for (const d of st.dups) {
        const carry = callsCarrying(s, d.callIndex);
        usd += carryCost(d.resultTokens, carry, modelAt(s, d.callIndex));
        tokens += d.resultTokens * (1 + carry);
        ctx.claimed.add(d);
      }
      const file = shortPath(target, s.cwd);
      findings.push({
        detector: id,
        severity: severity(usd),
        title: `${file} read ${st.dups.length + 1}× without changes`,
        wastedUsd: usd,
        wastedTokens: tokens,
        session: sessionRef(s),
        evidence: st.dups.map((d) => `re-read at call #${d.callIndex + 1} (${d.resultTokens.toLocaleString('en-US')} tokens)`),
        fix: 'Tell the agent the file is already in context, or read only the lines you need (offset/limit, Grep). Put stable architecture notes in a short doc instead of re-reading source.',
        meta: { target, count: st.dups.length + 1 },
      });
    }
  }
  return findings;
}

function compactedBetween(s, a, b) {
  return s.compactions.some((ci) => ci > a && ci <= b);
}

/** Reads of different line ranges of the same file are not duplicates. */
function partial(t, prev) {
  const r = (x) => `${x.input?.offset ?? ''}:${x.input?.limit ?? ''}`;
  return r(t) !== r(prev);
}
