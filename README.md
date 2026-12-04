<div align="center">

# 🩻 tokray

**X-ray your AI coding agents. See where the tokens went, why, and how to stop the leak.**

[![CI](https://github.com/karthikrshet/tokray/actions/workflows/ci.yml/badge.svg)](https://github.com/karthikrshet/tokray/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-a855f7.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A518-339933)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![Privacy](https://img.shields.io/badge/data-stays%20local-22d3ee)

```bash
npx tokray
```

One command. No signup, no API key, no proxy. It reads the session logs your agents already keep
on your machine and tells you what you wasted.

<img src="assets/wrapped-example.png" width="720" alt="tokray wrapped card: 80% of my AI agent spend was waste, grade F, biggest leak prompt-cache misses" />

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
npx tokray                 # last 30 days, every supported agent
npx tokray --since 7d      # just this week
npx tokray fix             # what to change (add --apply for the safe automatic fixes)
npx tokray wrapped         # shareable card → tokray-wrapped.svg
```

No agent history yet? See every report on sample data:

```bash
git clone https://github.com/karthikrshet/tokray && cd tokray && npm run demo
```

Example output (from `npm run demo`):

```text
🩻 tokray  3 sessions · Nov 20 · Claude Code, Codex CLI

  Spent      $2.35  18 calls · 822.9k tokens
  Wasted     $1.88  ████████████████░░░░ 80%  Grade F · On fire
  Cache hit  57%

Where it leaked
  Prompt-cache misses            $1.09  2 findings
  Oversized tool outputs         $0.47  2 findings
  Repeated file reads            $0.21  2 findings
  Premium model on simple tasks  $0.05  1 finding
  Retry loops and error streaks  $0.05  1 finding
  Bloated instruction files      $0.01  1 finding

Top fixes (3 of 9)
   1. [MEDIUM] 1 cache miss: cache expired after an idle gap  $0.55
      shop · Claude Code · sess-main
      ↳ call #9 re-wrote 107,000 tokens (idle 10 min)
      Fix: The prompt cache lives about 5 minutes. Before a long break, run /compact …
   2. [MEDIUM] 1 cache miss: instructions file edited mid-session  $0.55
      ↳ call #8 re-wrote 95,000 tokens (CLAUDE.md)
   3. [MEDIUM] Read package-lock.json returned 40,000 tokens  $0.37
      ↳ call #2, carried by 7 later call(s)
      Fix: This is a generated/vendored file. Block it: tokray fix --apply adds a Read deny rule …
```
