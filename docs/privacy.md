# Privacy

tokray is designed so you can run it on a work laptop without asking anyone.

- **No network.** tokray never opens a socket. This is enforced by a test that runs every command
  with Node's networking disabled ([tests/trust.test.js](../tests/trust.test.js)). There is no telemetry, update check or analytics.
  The dashboard HTML has a Content-Security-Policy of `default-src 'none'` and loads nothing remote.
- **Read-only by default.** `scan`, `dashboard`, `wrapped`, `sessions`, `statusline` and `ci` only
  read files. Writes happen only when you ask:
  - `fix --apply` adds deny rules to `.claude/settings.json` in your project (backup first).
  - `statusline --install` adds a `statusLine` entry to `.claude/settings.json` (or `~/.claude/settings.json`
    with `--global`), with a backup, and never replaces another status line without `--force`.
  - `fix --apply` and `mark` append a timestamp and your note to `~/.tokray/state.json`, used for
    before/after savings. No prompts, code or paths from transcripts are stored.
- **What leaves your hands is your choice.** Outputs you create yourself:
  - `tokray wrapped` card: totals, grade, the biggest leak category and your optional handle. No
    prompts, code, file names or paths.
  - `tokray dashboard` / `--md` / `--json`: include project folder names, session ids, file paths
    and commands from findings. Review them before sharing outside your team.
- **No dependencies at runtime**, so there is no third-party code running against your transcripts.
