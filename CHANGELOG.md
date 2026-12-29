# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semver](https://semver.org).

## [Unreleased]

### Security

- `statusline --install` wrote `npx -y tokray statusline` into the settings of Claude Code. tokray is not on
  npm, so anybody could have published a package with that name, and it would have run on every computer with
  this status line. It now runs a local copy in `~/.tokray/cli` and never fetches anything.
  **If you installed the status line before, run `npx github:karthikrshet/tokray statusline --install` once.**

### Fixed

- Every command in the docs runs from GitHub. `npx tokray` did not work.

## [0.2.1] - 2026-12-05

### Fixed

- `--since` now counts only calls inside the window. Long-running or resumed sessions no longer pull
  months of older calls into short windows. ([#9](https://github.com/karthikrshet/tokray/issues/9))
- Cache doctor respects Claude Code's **1-hour prompt cache**: 1h writes are priced at 2× input, and idle
  gaps under an hour are no longer blamed on cache expiry in 1h sessions. ([#10](https://github.com/karthikrshet/tokray/issues/10))
- Dollar amounts are now clearly labelled as **API list prices** in the terminal, markdown, dashboard and
  card. ([#11](https://github.com/karthikrshet/tokray/issues/11))

### Added

- `--plan subscription` (also `--units share`, `TOKRAY_PLAN`): shows every amount as a share of usage
  instead of dollars, for Claude / ChatGPT plan users. tokray suggests it when it sees a claude.ai login. ([#11](https://github.com/karthikrshet/tokray/issues/11))

Thanks to [@skalra90](https://github.com/skalra90) for all three reports.

## [0.2.0] - 2026-12-04

### Added

- **Live status line** for Claude Code: `tokray statusline` (`--install`, `--global`, `--force`) shows
  cost, context size, cache hit rate, leaks, and warnings for the latest call.
- **Before/after savings**: `fix --apply` and the new `tokray mark [note]` remember a date; reports show
  waste before vs after and what it saved.
- **Weekly trend** in the terminal, markdown, JSON and dashboard.
- Dashboard: savings banner, weekly trend chart, click a session to drill into its findings.
- **Gemini CLI** and **OpenCode** support (beta), including OpenCode SQLite via built-in `node:sqlite`.
- **Trust checks** in CI: every command runs with networking disabled; the build fails on any runtime
  dependency or non-built-in import; CodeQL and OpenSSF Scorecard.
- Demo GIFs for the terminal and dashboard (`scripts/record-demo.mjs`), and `docs/accuracy.md`.
- `FORCE_COLOR` support and brand-orange waste bars in the terminal.

## [0.1.0] - 2026-12-04

### Added

- `tokray scan`: spend, waste, grade, leak breakdown and top fixes from Claude Code and Codex CLI transcripts.
- Six detectors: repeated file reads, oversized tool outputs, retry loops and error streaks,
  prompt-cache misses with reasons (cache doctor), bloated instruction files, premium model on simple tasks.
- `tokray dashboard`: offline, self-contained HTML dashboard in white and orange, built with React and react-icons.
- `tokray wrapped`: shareable 1200×630 SVG card and share text.
- `tokray fix`: fix plan, paste-ready rules block, and `--apply` for Claude Code deny rules with backups.
- `tokray ci` and a GitHub Action that fail PRs which bloat always-loaded agent instructions.
- `tokray sessions` and `tokray detectors`.
- Built with [Saarthi](https://github.com/karthikrshet/saarthi); see ACKNOWLEDGMENTS.md.
- JSON (versioned schema) and markdown output, local currency display, price overrides via `TOKRAY_PRICES`.
