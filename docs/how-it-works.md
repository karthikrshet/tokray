# How tokray works

```
transcripts on disk ──► parsers ──► normalized sessions ──► detectors ──► report ──► terminal / json / md / dashboard / card
```

## 1. Finding transcripts

| Agent | Default location | Override |
|---|---|---|
| Claude Code | `~/.claude/projects/<encoded-folder>/<session>.jsonl` | `--claude-dir`, `TOKRAY_CLAUDE_DIR` |
| Codex CLI | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` | `--codex-dir`, `TOKRAY_CODEX_DIR`, `CODEX_HOME` |
| Gemini CLI (beta) | `~/.gemini/tmp/<project-hash>/chats/session-*.json` | `--gemini-dir`, `TOKRAY_GEMINI_DIR` |
| OpenCode (beta) | `~/.local/share/opencode/storage/{session,message,part}/…` or `opencode.db` | `--opencode-dir`, `TOKRAY_OPENCODE_DIR`, `OPENCODE_DATA_DIR`, `XDG_DATA_HOME` |

Files older than `--since` (by modification time) are skipped before they are read.

## 2. Parsing

Every parser returns the same shape (`src/session.js`): a list of **calls** (one per billed model
response, with input / output / cache-write / cache-read tokens) and a list of **tools** (name,
kind, target path or command, result size, error flag, and the call that requested it).

### Claude Code details

- Claude Code writes **one JSONL line per content block**, and each line repeats the full `usage`
  of the API response. Summing usage per line over-counts by 2–3×. tokray keys calls by
  `message.id` (then `requestId`) and counts each response once.
- `tool_use` blocks are linked to `tool_result` blocks by id; result size is estimated from text
  length (~4 characters per token; images count as ~1.5k tokens).
- `system` lines with `subtype: compact_boundary` mark compactions.
- `isSidechain` marks subagent traffic; the cache doctor only looks at the main thread.
- Corrupt or half-written lines are skipped and counted.

### Codex details

- Usage comes from `event_msg` → `token_count` → `info.last_token_usage`. Codex's
  `input_tokens` **includes** cached tokens, so tokray splits them into uncached input and cache reads.
- Codex sometimes emits the same `token_count` twice; events whose running total did not change are ignored.
- Shell calls arrive as `["bash", "-lc", "<script>"]`; single-file prints (`cat`, `sed -n`, …)
  are treated as file reads so repeated reads are caught for Codex too.

### Gemini CLI details (beta)

- One JSON document per session (`messages[]`); newer builds may write JSONL snapshots (`$set.messages`,
  latest wins). Usage is on `type: "gemini"` messages: `cached` is part of `input`, `thoughts` are billed as output.
- Tool calls are inline (`toolCalls[]` with `args`, `result`, `status`).
- The file stores a project hash, not a folder, so projects show as a short hash.

### OpenCode details (beta)

- File storage: one JSON per message in `storage/message/<session>/`, tool parts in `storage/part/<message>/`,
  session folder in `storage/session/<project>/<session>.json`.
- SQLite storage (`opencode.db`, tables `session` / `message` / `part` with JSON `data`) is read with Node's
  built-in `node:sqlite` (Node 22.5+). On older Node it is skipped.
- Tokens: `input` excludes cache; `cache.read` / `cache.write` map to cache reads and writes; `reasoning` is billed as output.
- Child sessions (`parentID`) are subagents.

## 3. Pricing

`src/lib/pricing.js` matches model ids to list prices (USD per million tokens for input, output,
cache write, cache read). Override any family with `TOKRAY_PRICES=prices.json`. Results are
estimates for **comparing waste**, not invoices.

## 4. Trends and savings

Weekly trend: sessions are grouped by the UTC week (Monday start) they began in, and each week is analyzed
on its own. Savings: sessions before and after your latest mark (`fix --apply` or `tokray mark`) are
analyzed separately; saved = (waste % before − waste % after) × spend after.

## 5. Report

`src/analyze.js` adds up spend, runs the detectors, caps total waste at 90% of spend, and assigns
a grade. Every output (terminal, `--json`, `--md`, dashboard, card) renders from that one object.

The JSON output has a `schemaVersion` that changes only on breaking changes.
