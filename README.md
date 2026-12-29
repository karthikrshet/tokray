<div align="center">

# 🩻 tokray

**X-ray your AI coding agents. See where the tokens went, why, and how to stop the leak.**

[![CI](https://github.com/karthikrshet/tokray/actions/workflows/ci.yml/badge.svg)](https://github.com/karthikrshet/tokray/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-a855f7.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A518-339933)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![Privacy](https://img.shields.io/badge/data-stays%20local-22d3ee)
[![CodeQL](https://github.com/karthikrshet/tokray/actions/workflows/codeql.yml/badge.svg)](https://github.com/karthikrshet/tokray/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/karthikrshet/tokray/badge)](https://scorecard.dev/viewer/?uri=github.com/karthikrshet/tokray)
[![Built with Saarthi](https://img.shields.io/badge/built%20with-Saarthi-f97316)](https://github.com/karthikrshet/saarthi)

```bash
npx github:karthikrshet/tokray
```

It runs straight from GitHub. tokray is not on npm yet, so do not run `npx tokray` without the `github:` part.

One command. No signup, no API key, no proxy. It reads the session logs your agents already keep
on your machine and tells you what you wasted.

<img src="assets/demo-terminal.gif" width="760" alt="Terminal demo: npx tokray shows spend, waste and top fixes, then tokray fix prints a fix plan, then tokray wrapped saves a share card" />

</div>

---

## Why

Every developer now runs coding agents, and almost nobody knows where their tokens go. Usage
dashboards tell you **how much** you spent. tokray tells you **why**, and what to change:

- the 40k-token lockfile your agent read in full, then re-sent on every later call
- the same file read three times without a single edit in between
- `npm test` failing five times in a row while the agent guessed
- the prompt cache you threw away by editing `CLAUDE.md` mid-session or walking away for ten minutes
- Opus answering "what does `git stash` do?"

## Quick start

```bash
npx github:karthikrshet/tokray                 # last 30 days, every supported agent
npx github:karthikrshet/tokray --since 7d      # just this week
npx github:karthikrshet/tokray dashboard       # clean offline HTML report → tokray-dashboard.html
npx github:karthikrshet/tokray fix             # what to change (add --apply for the safe automatic fixes)
npx github:karthikrshet/tokray statusline --install   # live cost + leak warnings inside Claude Code
npx github:karthikrshet/tokray wrapped         # shareable card → tokray-wrapped.svg
```

No agent history yet? See every report on sample data:

```bash
git clone https://github.com/karthikrshet/tokray && cd tokray && npm run demo
```

The share card `tokray wrapped` makes:

<img src="assets/wrapped-example.png" width="600" alt="tokray wrapped card in white and orange: waste percentage, grade, biggest leak, spend, cache hit rate and tokens" />

## Dashboard

`tokray dashboard` writes one self-contained HTML file: white and orange, built with React and
[react-icons](https://react-icons.github.io/react-icons/), and it works offline. Filter findings by
severity, search them, click a leak or a session to drill in, see your weekly trend and savings,
expand the evidence, print it, or copy your share text. The file carries a strict Content-Security-Policy and loads nothing from the network,
so you can email it or attach it to an issue.

<img src="assets/demo-dashboard.gif" width="800" alt="Dashboard walkthrough: savings banner, weekly trend chart, clicking a leak to filter findings, expanding evidence, filtering by severity, searching, and clicking a session to drill in" />

React is only a build-time dependency: the UI is pre-bundled into the package, so `npx github:karthikrshet/tokray`
still installs **zero** runtime dependencies.

## Live status line (Claude Code)

See cost and leaks while you work, not a week later:

```text
🩻 $1.24 · ctx 84k · cache 91% · ⚠ 2 leaks $0.31 · cache miss: idle 9 min
```

```bash
npx github:karthikrshet/tokray statusline --install          # this project (.claude/settings.json)
npx github:karthikrshet/tokray statusline --install --global # every project (~/.claude/settings.json)
```

It warns on the latest call: a cache miss and why, three failures in a row, or a huge tool output.
It never replaces an existing status line unless you pass `--force`, and it backs up your settings first.
The status line runs a copy in `~/.tokray/cli`, so it is fast and never downloads anything. Run the command
again to update it.

## Did the fixes work? Before/after savings

`tokray fix --apply` remembers the date. Every later scan compares waste before and after it:

```text
  ▼ Since Nov 24 (tokray fix --apply): waste 81% → 22%, saved ≈$0.30
```

Changed something by hand, like trimming `CLAUDE.md`? Mark it: `npx github:karthikrshet/tokray mark "trimmed CLAUDE.md"`.
Only a timestamp and your note are stored (`~/.tokray/state.json`). Every report also shows a
**weekly trend**, so you can watch waste go down.

## What it finds

| Detector | What it catches | How waste is counted |
|---|---|---|
| **Prompt-cache misses** (cache doctor) | Calls that re-wrote the whole context instead of reading it from cache, with the reason: idle gap past the cache TTL, instructions edited mid-session, model switched, or prompt prefix changed | Re-written tokens × (cache-write price − cache-read price) |
| **Oversized tool outputs** | One tool result above 8k tokens: whole-file reads, noisy test logs, huge MCP responses, generated files | Tokens above a 2k "well-scoped" result, re-sent on every later call until compaction |
| **Repeated file reads** | The same file read again with no edit in between (shell `cat`/`sed -n` reads count too) | Each duplicate copy × the calls that carried it |
| **Retry loops and error streaks** | The same tool call with identical input 3+ times, or 3+ failing calls in a row | Repeated results, plus the calls spent on failing attempts |
| **Bloated instruction files** | `CLAUDE.md` / `AGENTS.md` (project + user) above ~2.5k tokens, loaded on every call | Tokens over budget × every call in that project |
| **Premium model on simple tasks** | Short, tool-light sessions on Opus-class models | Difference vs. a cheaper model for the same tokens |

Detectors run in a fixed order and **claim** the tool calls they explain, so the same tokens are
never counted twice. Total waste is capped at 90% of spend. Run `tokray detectors` for the list.
Details and formulas: [docs/detectors.md](docs/detectors.md).

### Grades

| Grade | Waste | |
|---|---|---|
| **A** | under 10% | Lean |
| **B** | 10–20% | Tidy |
| **C** | 20–30% | Leaky |
| **D** | 30–45% | Wasteful |
| **F** | 45%+ | On fire |

## Commands

| Command | What it does |
|---|---|
| `tokray` / `tokray scan` | The full X-ray: spend, waste, grade, where it leaked, top fixes |
| `tokray dashboard` | Offline HTML dashboard (`--out report.html`) |
| `tokray fix` | A fix plan: automatic changes, a checklist, and a paste-ready rules block. Add `--apply` to write the automatic ones |
| `tokray wrapped` | A 1200×630 SVG card plus share text. `--out card.svg`, `--handle @you` |
| `tokray sessions` | Your most expensive sessions |
| `tokray statusline` | Live one-line status for Claude Code (`--install`, `--global`, `--force`) |
| `tokray mark [note]` | Remember a change so later scans show savings since then |
| `tokray ci` | Fails a PR that bloats always-loaded agent instructions (see below) |
| `tokray detectors` | What tokray looks for |

### Options

| Option | Default | |
|---|---|---|
| `--since` | `30d` | `7d`, `12h`, `2w`, `3m`, `all`, or a date like `2026-11-01` |
| `--agent` | all | `claude`, `codex`, `gemini` or `opencode` |
| `--project` | all | Only sessions whose folder name or path matches |
| `--plan` | `api` | `subscription` shows every amount as a share of your usage instead of API-price dollars (for Claude / ChatGPT plan users). Also `TOKRAY_PLAN` |
| `--currency` / `--rate` | `usd` | `--currency inr` uses a built-in rough rate (shown as `≈`); add `--rate 88.4` for an exact one |
| `--json` / `--md` | terminal | Machine-readable JSON (versioned schema) or a markdown report for issues and PRs |
| `--out` | stdout | Write the report or card to a file |
| `--limit` / `--verbose` | `8` | How many findings to show / show all evidence |
| `--claude-dir` / `--codex-dir` | `~/.claude/projects`, `~/.codex/sessions` | Point at other transcript folders. Also `TOKRAY_CLAUDE_DIR`, `TOKRAY_CODEX_DIR`, `CODEX_HOME` |
| `--gemini-dir` / `--opencode-dir` | `~/.gemini/tmp`, `~/.local/share/opencode` | Also `TOKRAY_GEMINI_DIR`, `TOKRAY_OPENCODE_DIR`, `OPENCODE_DATA_DIR` |

### `tokray fix`

```text
◆ Fix plan (dry run, add --apply to write the automatic ones)

Automatic · Claude Code deny rules so agents stop loading generated files
  ~/code/shop/.claude/settings.json (this waste cost $0.37)
    + Read(./package-lock.json)

Checklist · do these once, save every session
  1. The prompt cache lives about 5 minutes. Before a long break, run /compact …
  2. Editing CLAUDE.md / AGENTS.md / settings changes the start of the prompt …

Paste into CLAUDE.md / AGENTS.md · only rules for problems found, ~100 tokens
  ## Token hygiene (from tokray)
  - If the same command fails twice, stop and explain the error before trying again.
```

Only safe, reversible changes are automated: `--apply` adds `permissions.deny` read rules for
generated and vendored files (lockfiles, `node_modules`, `dist`, …) to `.claude/settings.json`,
keeps everything already in that file, writes a `.tokray-bak` backup first, and never touches a
file it cannot parse.

## Keep your agent context lean in CI

Every token in `CLAUDE.md`, `AGENTS.md`, `.cursor/rules`, `.claude/rules`, `GEMINI.md` or
`.github/copilot-instructions.md` is paid on **every call, by every developer**. `tokray ci`
compares those files with the base branch and fails when they grow too much.

```yaml
# .github/workflows/agent-context.yml
name: Agent context budget
on: pull_request
jobs:
  tokray:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: karthikrshet/tokray@main
        with:
          max-increase: '10%'   # or a token count, e.g. '500'
          budget: '4000'        # optional hard cap
```

The job summary shows a per-file table and what the change costs per developer per month. Locally:

```bash
npx github:karthikrshet/tokray ci --base origin/main --max-increase 10%
```

## Privacy

- tokray reads files that are already on your disk and makes **no network requests**.
- Nothing is uploaded, logged or cached. The wrapped card contains totals only: no prompts,
  code, file contents or paths.
- Zero dependencies, so there is no supply chain to trust beyond Node itself.

### Don't trust us, check it

These guarantees are enforced by tests that run on every commit ([tests/trust.test.js](tests/trust.test.js)):

- **No network, proven.** Every command runs with Node's networking disabled (`http`, `https`, `net`,
  `tls`, `dns`, `fetch`, WebSocket). Any attempt to connect fails the build.
- **No runtime dependencies, proven.** The build fails if `package.json` gains a dependency or any
  shipped file imports something other than a `node:` built-in or a local file.
- **Scanned.** CodeQL on every PR and an OpenSSF Scorecard for the repository's security practices.
- **Small enough to read.** The whole CLI is ~2,000 lines of plain JavaScript in `src/`.

More in [docs/privacy.md](docs/privacy.md).

## How costs are estimated

Costs use public **API list prices** per million tokens for input, output, cache writes (5-minute
and 1-hour rates) and cache reads, matched by model family (Opus, Sonnet, Haiku, GPT-5, Gemini, …). They are **estimates for finding
waste**, not a bill: subscriptions, discounts and batch pricing are not modelled.

Override any price with a JSON file:

```bash
echo '{"opus": [5, 25, 6.25, 0.5]}' > prices.json
TOKRAY_PRICES=prices.json npx github:karthikrshet/tokray
```

Tool-result sizes are estimated at ~4 characters per token. Claude Code writes one log line per
content block and repeats the usage on each, so tokray dedupes by message id; summing raw lines
over-counts cost. How every number is derived: [docs/how-it-works.md](docs/how-it-works.md). What is
exact, what is estimated, and how to check tokray against your own bill: [docs/accuracy.md](docs/accuracy.md).

## Supported agents

| Agent | Reads | Status |
|---|---|---|
| Claude Code | `~/.claude/projects/**/*.jsonl` | ✅ full: cache doctor, deny-rule fixes, live status line |
| OpenAI Codex CLI | `~/.codex/sessions/**/rollout-*.jsonl` | ✅ usage, reads, loops, instruction files |
| Gemini CLI | `~/.gemini/tmp/*/chats/session-*.json` | 🧪 beta: usage, tools, `GEMINI.md`. Projects show as a hash (Gemini stores no folder path) |
| OpenCode | `~/.local/share/opencode` (file storage, or `opencode.db` on Node 22.5+) | 🧪 beta: usage incl. cache, tools, project folders |
| Cursor and others | | 🛠 planned, PRs welcome ([how](CONTRIBUTING.md#adding-an-agent)) |

Beta parsers are built from the formats as documented by the community and tested on synthetic
sessions. If yours looks wrong, please [open an issue](https://github.com/karthikrshet/tokray/issues/new?template=new_agent.yml).

## FAQ

**Will this slow down my agent?** No. tokray never runs during a session. It only reads logs afterwards.

**Is 80% waste realistic?** The demo data is deliberately wasteful so every detector fires. Your own
number depends on your habits and project. Run it and post your grade.

**Why does a big file read cost so much more than its size?** Everything that enters the context is
re-sent on every following call until the conversation is compacted. A 40k-token file read early in a
50-call session is paid for 50 times (mostly at the cheaper cache-read price).

**Does it work with a Claude or ChatGPT subscription?** Yes. You don't pay per token, but waste still
burns through your usage limits. Run `npx github:karthikrshet/tokray --plan subscription` and every amount is shown as a
share of your usage ("14% of usage") instead of API-price dollars. tokray suggests this when it sees a
claude.ai login.

**How does it relate to Saarthi?** tokray was built with [Saarthi](https://github.com/karthikrshet/saarthi)
and grew out of its `saarthi cost` command. Saarthi keeps sessions disciplined; tokray shows what they cost.

## Roadmap

- [x] Gemini CLI and OpenCode (beta)
- [x] Live status line in Claude Code
- [x] Before/after savings and weekly trends
- [ ] Cursor and more agents
- [ ] Team memory: turn "you explained this in 14 sessions" into a saved note
- [ ] Opt-in anonymous benchmark: which agent setups are most token-efficient

## Contributing

Issues and PRs are welcome. The project has zero runtime dependencies and every behaviour change
comes with a test: see [CONTRIBUTING.md](CONTRIBUTING.md). Adding a detector is one file in
`src/detectors/` plus a test.

```bash
npm test          # node:test, no install needed
npm run demo      # see the reports on sample transcripts
npm install && npm run build:ui   # only if you change the dashboard in web/
```

## Built with Saarthi

tokray was built with **[Saarthi](https://github.com/karthikrshet/saarthi)**, the agent harness by the same
author. It started as Saarthi's `saarthi cost` command, reuses its approach to reading transcripts,
and follows its zero-dependency conventions. Full credits, contributors and third-party notices are in
[ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md).

## License

[MIT](LICENSE) © 2026 Karthik Rajesh Shet. Built with [Saarthi](https://github.com/karthikrshet/saarthi).
