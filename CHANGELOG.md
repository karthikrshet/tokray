# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semver](https://semver.org).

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
