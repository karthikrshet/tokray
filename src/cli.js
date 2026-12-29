import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseSince } from './lib/args.js';
import { makeMoney, makeShare, PLANS } from './lib/currency.js';
import { detectPlan } from './lib/plan.js';
import { c, log, table, truncate } from './lib/format.js';
import { writeFile } from './lib/fsutil.js';
import { loadSessions } from './parsers/index.js';
import { analyze } from './analyze.js';
import { renderTerminal } from './report/terminal.js';
import { renderMarkdown } from './report/markdown.js';
import { renderJson } from './report/json.js';
import { AGENT_LABEL, shortDate } from './report/shared.js';
import { renderCard, shareText } from './wrapped/card.js';
import { renderDashboard } from './dashboard/html.js';
import { planFixes, applyDenyRules } from './fix/index.js';
import { rulesBlock } from './fix/rules.js';
import { measureTree, measureRef, compare, verdict, renderCiMarkdown } from './ci/context-budget.js';
import { DETECTORS } from './detectors/index.js';
import { weeklyTrend, savingsSince } from './trends.js';
import { statusLine, installStatusLine } from './statusline.js';
import { addMark, latestMark, readState } from './lib/state.js';

const PKG = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'));

export const HELP = `${c.bold('🩻 tokray')} ${PKG.version} — X-ray your AI coding agent token spend

${c.bold('Usage')}
  tokray [command] [options]

${c.bold('Commands')}
  scan           Find wasted tokens and how to fix them (default)
  dashboard      Open-anywhere HTML dashboard (white + orange, works offline)
  wrapped        Make a shareable SVG card of your stats
  fix            Show fixes and a paste-ready rules block; --apply writes the safe ones
  sessions       List your most expensive sessions
  statusline     Live cost + leak warnings in Claude Code (--install to set it up)
  ci             Fail a PR that bloats always-loaded agent instructions
  mark [note]    Remember a change (e.g. trimmed CLAUDE.md) to measure savings after it
  detectors      List what tokray looks for

${c.bold('Options')}
  --since <t>        Time window: 7d, 12h, 2w, 3m, all, or 2026-11-01 (default 30d)
  --agent <a>        claude | codex | gemini | opencode (default: all)
  --project <p>      Only sessions whose folder matches
  --currency <c>     usd, inr, eur, gbp, jpy, … (default usd)
  --rate <n>         Exchange rate per USD (exact instead of built-in ≈)
  --plan <p>         api (dollars at API list price) | subscription (share of usage)
  --limit <n>        Findings to show (default 8)
  --json | --md      Machine-readable or markdown output
  --out <file>       Write the report/card to a file
  --verbose          Show every finding with full evidence
  --claude-dir <d>   Claude Code transcripts (default ~/.claude/projects)
  --codex-dir <d>    Codex transcripts (default ~/.codex/sessions)
  --gemini-dir <d>   Gemini CLI sessions (default ~/.gemini/tmp) [beta]
  --opencode-dir <d> OpenCode data folder (default ~/.local/share/opencode) [beta]

${c.bold('ci options')}
  --base <ref>         Git ref to compare with (default origin/main)
  --max-increase <x>   Allowed growth: 10% or a token count (default 10%)
  --budget <n>         Absolute cap on always-loaded tokens

Everything runs locally. Transcripts never leave your machine.
Built with Saarthi · https://github.com/karthikrshet/saarthi
`;

export async function main(argv) {
  const args = parseArgs(argv);
  if (args.version) return console.log(PKG.version);
  const cmd = args._[0] || 'scan';
  if (args.help || cmd === 'help') return console.log(HELP);
  const commands = { scan, dashboard, wrapped, fix, sessions, ci, detectors, mark, statusline };
  const run = commands[cmd];
  if (!run) {
    log.err(`Unknown command "${cmd}".`);
    console.log(HELP);
    return 2;
  }
  return run(args);
}

function load(args) {
  const since = parseSince(args.since);
  const { sessions, scanned } = loadSessions({ since, agent: args.agent, project: args.project, claudeDir: args.claudeDir, codexDir: args.codexDir, geminiDir: args.geminiDir, opencodeDir: args.opencodeDir });
  const report = analyze(sessions);
  const plan = resolvePlan(args);
  const money = plan === 'subscription' ? makeShare(report.totals.usd) : makeMoney({ currency: args.currency, rate: args.rate });
  report.plan = plan;
  report.planHint = !args.plan && plan === 'api' && detectPlan() === 'subscription';
  report.trend = weeklyTrend(sessions);
  report.savings = savingsSince(sessions, latestMark(readState()));
  return { sessions, scanned, money, report };
}

function resolvePlan(args) {
  const raw = args.plan ?? (args.units === 'share' || args.units === 'tokens' ? 'subscription' : undefined) ?? process.env.TOKRAY_PLAN;
  if (raw === undefined || raw === true) return 'api';
  const plan = String(raw).toLowerCase();
  if (!PLANS.includes(plan)) throw new Error(`Unknown --plan "${raw}". Use: api, subscription.`);
  return plan;
}

function explainEmpty(scanned) {
  log.warn('No agent sessions found.');
  for (const s of scanned) console.log(`  ${s.found ? c.green('✔') : c.dim('–')} ${s.label}${s.beta ? ' (beta)' : ''}: ${s.dir} ${c.dim(s.found ? `(${s.files} item(s) in range)` : '(not found)')}`);
  console.log(c.dim('  Try --since all, or point at a folder with --claude-dir / --codex-dir.'));
}

function scan(args) {
  const { scanned, money, report } = load(args);
  let text;
  if (args.json) text = renderJson(report, { money });
  else if (args.md) text = renderMarkdown(report, { money, limit: Number(args.limit) || 10 });
  else {
    if (!report.totals.calls) {
      explainEmpty(scanned);
      return 0;
    }
    text = renderTerminal(report, { money, limit: Number(args.limit) || 8, verbose: args.verbose });
  }
  if (args.out) {
    writeFile(args.out, text);
    log.ok(`Report written to ${args.out}`);
  } else console.log(text);
  return 0;
}

function dashboard(args) {
  const { money, report } = load(args);
  const out = typeof args.out === 'string' ? args.out : 'tokray-dashboard.html';
  writeFile(out, renderDashboard(report, { money, shareText: shareText(report, { money }), version: PKG.version }));
  log.ok(`Dashboard saved to ${c.bold(out)}`);
  console.log(c.dim(`  Open it in any browser: ${path.resolve(out)}`));
  console.log(c.dim('  It is a single offline file. Nothing is uploaded.'));
  return 0;
}

function wrapped(args) {
  const { scanned, money, report } = load(args);
  if (!report.totals.calls) {
    explainEmpty(scanned);
    return 0;
  }
  const out = typeof args.out === 'string' ? args.out : 'tokray-wrapped.svg';
  writeFile(out, renderCard(report, { money, handle: typeof args.handle === 'string' ? args.handle : '' }));
  log.ok(`Card saved to ${c.bold(out)} (1200×630, ready for X / LinkedIn)`);
  console.log('');
  console.log(shareText(report, { money }));
  console.log('');
  console.log(c.dim('Tip: open the SVG in a browser and screenshot it, or convert with any SVG→PNG tool.'));
  return 0;
}

function fix(args) {
  const { scanned, money, report } = load(args);
  if (!report.totals.calls) {
    explainEmpty(scanned);
    return 0;
  }
  const plan = planFixes(report, { project: args.project });
  log.step(args.apply ? 'Applying fixes' : 'Fix plan (dry run, add --apply to write the automatic ones)');
  if (plan.auto.length) {
    console.log(`\n${c.bold('Automatic')} ${c.dim('· Claude Code deny rules so agents stop loading generated files')}`);
    for (const a of plan.auto) {
      console.log(`  ${a.file} ${c.dim(`(this waste cost ${money.fmt(a.usd)})`)}`);
      for (const r of a.rules) console.log(`    + ${r}`);
      if (args.apply) {
        const res = applyDenyRules(a.file, a.rules);
        if (!res.ok) log.err(`${a.file}: ${res.error}`);
        else if (!res.added.length) log.info('already present, nothing to change');
        else log.ok(`added ${res.added.length} rule(s)${res.backup ? `, backup at ${res.backup}` : ''}`);
      }
    }
    if (args.apply) {
      addMark({ note: 'tokray fix --apply' });
      log.info('Marked today as your "after" date. Future scans show what the fixes saved.');
    }
  } else console.log(c.dim('\nNo automatic fixes for these sessions.'));
  if (plan.manual.length) {
    console.log(`\n${c.bold('Checklist')} ${c.dim('· do these once, save every session')}`);
    plan.manual.slice(0, Number(args.limit) || 8).forEach((m, i) => {
      console.log(`  ${c.bold(String(i + 1) + '.')} ${m.fix}`);
      console.log(`     ${c.dim(`${m.count} finding(s), ${money.fmt(m.usd)} · e.g. ${truncate(m.title, 70)}`)}`);
    });
  }
  const block = rulesBlock(report.findings);
  if (block) {
    console.log(`\n${c.bold('Paste into CLAUDE.md / AGENTS.md')} ${c.dim('· only rules for problems found, ~100 tokens')}`);
    console.log(block.replace(/^/gm, '  '));
  }
  console.log('');
  return 0;
}

function sessions(args) {
  const { scanned, money, report } = load(args);
  if (!report.totals.calls) {
    explainEmpty(scanned);
    return 0;
  }
  if (args.json) return console.log(JSON.stringify(report.sessions, null, 2));
  const rows = report.sessions.slice(0, Number(args.limit) || 15).map((s) => [shortDate(s.start), AGENT_LABEL[s.agent] || s.agent, truncate(s.project, 20), truncate(s.id, 14), s.calls, money.fmt(s.usd)]);
  console.log(table(rows, ['date', 'agent', 'project', 'session', 'calls', 'cost']));
  return 0;
}

function ci(args) {
  const root = path.resolve(typeof args.path === 'string' ? args.path : '.');
  const base = typeof args.base === 'string' ? args.base : 'origin/main';
  const result = compare(measureRef(root, base), measureTree(root));
  const v = verdict(result, { maxIncrease: args.maxIncrease ?? '10%', budget: args.budget });
  const md = renderCiMarkdown(result, v);
  if (args.json) console.log(JSON.stringify({ ...result, ...v }, null, 2));
  else console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  if (typeof args.out === 'string') writeFile(args.out, md);
  return v.pass ? 0 : 1;
}

function statusline(args) {
  if (args.install) {
    const r = installStatusLine({ global: Boolean(args.global), force: Boolean(args.force) });
    if (!r.ok) {
      log.err(`${r.file}: ${r.error}`);
      return 1;
    }
    if (!r.changed) log.info(`Already installed in ${r.file}, and updated to this version`);
    else log.ok(`Status line installed in ${r.file}${r.backup ? ` (backup: ${r.backup})` : ''}`);
    console.log(c.dim('  Restart Claude Code to see it. Remove the "statusLine" entry to turn it off.'));
    return 0;
  }
  let payload = {};
  if (!process.stdin.isTTY) {
    try {
      payload = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
    } catch {
      payload = {};
    }
  } else {
    console.log('tokray statusline reads the JSON Claude Code sends to status-line commands.');
    console.log('Set it up with: npx github:karthikrshet/tokray statusline --install   (add --global for all projects)');
    return 0;
  }
  const money = resolvePlan(args) === 'subscription' ? { fmt: () => '' } : makeMoney({ currency: args.currency, rate: args.rate });
  const color = !process.env.NO_COLOR && args.color !== false;
  try {
    console.log(statusLine(payload, { color, money: money.fmt }));
  } catch {
    console.log('🩻 tokray');
  }
  return 0;
}

function mark(args) {
  const note = args._.slice(1).join(' ') || 'manual change';
  const m = addMark({ note, project: typeof args.project === 'string' ? path.resolve(args.project) : '' });
  log.ok(`Marked ${new Date(m.at).toISOString().slice(0, 16).replace('T', ' ')} UTC: "${m.note}"`);
  console.log(c.dim('  Scans will now compare waste before and after this point. Stored in ~/.tokray/state.json (no content).'));
  return 0;
}

function detectors() {
  console.log(table(DETECTORS.map((d) => [d.id, d.description]), ['detector', 'what it finds']));
  return 0;
}
