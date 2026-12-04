# Privacy

tokray is designed so you can run it on a work laptop without asking anyone.

- **No network.** tokray never opens a socket. There is no telemetry, update check or analytics.
  The dashboard HTML has a Content-Security-Policy of `default-src 'none'` and loads nothing remote.
- **Read-only by default.** `scan`, `dashboard`, `wrapped`, `sessions` and `ci` only read files.
  `fix` only writes when you pass `--apply`, only to `.claude/settings.json` in your project, and
  makes a backup first.
- **What leaves your hands is your choice.** Outputs you create yourself:
  - `tokray wrapped` card: totals, grade, the biggest leak category and your optional handle. No
    prompts, code, file names or paths.
  - `tokray dashboard` / `--md` / `--json`: include project folder names, session ids, file paths
    and commands from findings. Review them before sharing outside your team.
- **No dependencies at runtime**, so there is no third-party code running against your transcripts.
