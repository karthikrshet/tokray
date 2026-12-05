# Acknowledgments

## Built with Saarthi

tokray was built with **[Saarthi](https://github.com/karthikrshet/saarthi)**, the charioteer for
your coding agents, by the same author.

What tokray takes from Saarthi:

- **Origin.** tokray grew out of Saarthi's `saarthi cost` command, which reads Claude Code
  transcripts to report token usage. tokray turns that into a full waste X-ray across agents.
- **Transcript reading approach.** Walking `~/.claude/projects/**.jsonl`, reading usage and cache
  tokens per call, and the list-price model.
- **Conventions.** A zero-dependency Node CLI, tests with `node:test`, short agent instruction files,
  and a context budget that keeps always-loaded instructions lean.

Saarthi keeps agent sessions disciplined; tokray shows what they cost. Use them together.

Saarthi is © Karthik Rajesh Shet, MIT licensed.

## Contributors

| | Role |
|---|---|
| [Karthik Rajesh Shet](https://github.com/karthikrshet) | Creator and maintainer |
| [Sukhpreet Singh Kalra](https://github.com/skalra90) | Bug reports: `--since` windows, 1-hour cache, subscription pricing ([#9](https://github.com/karthikrshet/tokray/issues/9), [#10](https://github.com/karthikrshet/tokray/issues/10), [#11](https://github.com/karthikrshet/tokray/issues/11)) |
| Claude (Anthropic) | Co-author on part of the commit history, marked with `Co-Authored-By` trailers |

Want to be listed here? Send a PR: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Third-party software

Build-time packages bundled into the dashboard and card (React, react-icons, Lucide icons) are listed
with their licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
