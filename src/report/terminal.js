// Human-readable terminal report.
import { c, table, tokens, percent, bar, truncate } from '../lib/format.js';
import { AGENT_LABEL, dateRange, shortDate } from './shared.js';

const SEV = { high: (s) => c.red(s), medium: (s) => c.yellow(s), low: (s) => c.dim(s) };
const GRADE_COLOR = { A: c.green, B: c.green, C: c.yellow, D: c.red, F: c.red };

export function renderTerminal(report, { money, limit = 8, verbose = false } = {}) {
  const out = [];
  const t = report.totals;
  const agents = report.byAgent.map((a) => AGENT_LABEL[a.key] || a.key).join(', ');
  out.push('');
  out.push(`${c.bold('🩻 tokray')}  ${c.dim(`${t.sessions} session${t.sessions === 1 ? '' : 's'} · ${dateRange(report.range)} · ${agents || 'no agents'}`)}`);
  out.push('');
  if (!t.calls) {
    out.push('  No agent usage found in this time range.');
    return out.join('\n');
  }
  const totalTokens = t.input + t.output + t.cacheWrite + t.cacheRead;
  const g = report.waste;
  if (money.share) out.push(`  ${c.dim('Usage    ')}  ${c.bold(`${tokens(totalTokens)} tokens`)}  ${c.dim(`${t.calls} calls · subscription plan: amounts are shares of your usage`)}`);
  else out.push(`  ${c.dim('Spent    ')}  ${c.bold(money.fmt(t.usd))}  ${c.dim(`at API list prices · ${t.calls} calls · ${tokens(totalTokens)} tokens`)}`);
  out.push(`  ${c.dim('Wasted   ')}  ${c.bold(money.fmt(g.usd))}  ${c.orange(bar(g.pct, 20))} ${c.bold(percent(g.pct))}  ${GRADE_COLOR[g.grade](`Grade ${g.grade} · ${g.label}`)}`);
  out.push(`  ${c.dim('Cache hit')}  ${percent(t.cacheHitRate)}`);
  out.push('');
  const sv = report.savings;
  if (sv && sv.ready) {
    const msg = sv.improved
      ? `Since ${shortDate(sv.mark.at)} (${sv.mark.note}): waste ${percent(sv.before.pct)} → ${percent(sv.after.pct)}, saved ≈${money.fmt(sv.savedUsd)}`
      : `Since ${shortDate(sv.mark.at)} (${sv.mark.note}): waste ${percent(sv.before.pct)} → ${percent(sv.after.pct)}, no savings yet`;
    out.push(`  ${sv.improved ? c.green('▼') : c.yellow('▲')} ${c.bold(msg)}`);
    out.push('');
  } else if (sv && !sv.ready) {
    out.push(c.dim(`  Savings tracking since ${shortDate(sv.mark.at)}: needs sessions ${sv.before ? 'after' : 'before'} that date (try --since 60d).`));
    out.push('');
  }

  const leaks = report.byDetector.filter((d) => d.count);
  if (leaks.length) {
    out.push(c.bold('Where it leaked'));
    out.push(indent(table(leaks.map((d) => [d.title, money.fmt(d.usd), `${d.count} finding${d.count === 1 ? '' : 's'}`]))));
    out.push('');
  }

  const shown = report.findings.slice(0, verbose ? report.findings.length : limit);
  if (shown.length) {
    out.push(c.bold(`Top fixes${report.findings.length > shown.length ? ` (${shown.length} of ${report.findings.length})` : ''}`));
    shown.forEach((f, i) => {
      out.push(`  ${c.bold(String(i + 1).padStart(2))}. ${SEV[f.severity](`[${f.severity.toUpperCase()}]`)} ${f.title}  ${c.bold(money.fmt(f.wastedUsd))}`);
      out.push(`      ${c.dim(`${f.session.project || '?'} · ${AGENT_LABEL[f.session.agent] || f.session.agent} · ${truncate(f.session.id, 24)}`)}`);
      for (const e of f.evidence.slice(0, verbose ? 20 : 2)) out.push(`      ${c.dim('↳ ' + e)}`);
      if (!verbose && f.evidence.length > 2) out.push(`      ${c.dim(`↳ …${f.evidence.length - 2} more`)}`);
      out.push(`      ${c.cyan('Fix:')} ${f.fix}`);
    });
    out.push('');
  } else {
    out.push(c.green('  No waste patterns found. Nice and lean.'));
    out.push('');
  }

  if (report.trend && report.trend.length > 1) {
    out.push(c.bold('Weekly trend'));
    out.push(indent(table(report.trend.slice(-8).map((w) => [`wk of ${shortDate(w.week)}`, money.fmt(w.usd), `${c.orange(bar(w.pct, 12))} ${percent(w.pct)} waste`, `grade ${w.grade}`]))));
    out.push('');
  }
  if (report.byModel.length > 1 || verbose) {
    out.push(c.bold('By model'));
    out.push(indent(table(report.byModel.map((m) => [m.key, money.fmt(m.usd), `${m.calls} calls`]))));
    out.push('');
  }
  if (report.byProject.length > 1 || verbose) {
    out.push(c.bold('By project'));
    out.push(indent(table(report.byProject.slice(0, 8).map((p) => [p.key, money.fmt(p.usd), `${p.calls} calls`]))));
    out.push('');
  }
  const fixable = report.findings.filter((f) => f.fixId).length;
  out.push(c.dim(`Next: ${fixable ? `\`tokray fix\` (${fixable} auto-fixable) · ` : ''}\`tokray wrapped\` for a shareable card · \`tokray --help\``));
  if (report.planHint) out.push(c.dim('On a Claude subscription? Add --plan subscription to see share of usage instead of API-price dollars.'));
  out.push(
    c.dim(
      money.share
        ? 'Shares are weighted by API list price so expensive tokens count more. Nothing left this machine.'
        : `Dollar amounts are API list-price estimates, not what a subscription costs${money.approx ? `; ≈${money.rate} ${money.code.toUpperCase()}/USD` : ''}. Nothing left this machine.`,
    ),
  );
  return out.join('\n');
}

const indent = (s, n = 2) =>
  s
    .split('\n')
    .map((l) => ' '.repeat(n) + l)
    .join('\n');
