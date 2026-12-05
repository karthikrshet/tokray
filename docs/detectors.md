# Detectors

Each detector is one file in `src/detectors/`. They run in a fixed order and **claim** the tool calls
they explain (`ctx.claimed`), so the same tokens are never counted as waste twice.

Order: `repeated-reads` → `retry-loops` → `oversized-output` → `cache-breaks` → `context-files` → `model-overkill`.

Thresholds live in `src/detectors/util.js` (`DEFAULT_THRESHOLDS`).

## Key idea: carried context

Anything that enters the context (a tool result, a file) is re-sent on **every later call** until
the conversation is compacted. tokray prices that as one cache write plus one cache read per
later call:

```
carryCost(tokens, laterCalls) = tokens × cacheWritePrice + tokens × laterCalls × cacheReadPrice
```

`laterCalls` stops at the next compaction boundary.

## repeated-reads

A `read` of a path (Claude `Read`, or a shell `cat` / `nl` / `head` / `tail` / `sed -n` of one file)
when the same path was already read and **not edited since**, with no compaction in between.
Reads of different line ranges (`offset` / `limit`) are not duplicates.

Waste: `carryCost(resultTokens, laterCalls)` for every duplicate read.

## retry-loops

1. **Identical calls**: same tool name and input (keys sorted) 3+ times in a session. Reads are
   excluded (handled above). Waste: the repeated results' carried cost.
2. **Error streaks**: 3+ consecutive failing tool calls not already explained by (1). Waste: carried
   cost of the failed results plus the model calls that produced them.

## oversized-output

A single tool result ≥ 8,000 tokens. Waste counts only the part above a "well-scoped" 2,000
tokens: `carryCost(resultTokens − 2000, laterCalls)`.

Reads of generated or vendored files (lockfiles, `node_modules`, `dist`, `build`, `.next`,
`coverage`, minified bundles, source maps) get `fixId: 'deny-read'`, which `tokray fix --apply`
turns into a Claude Code `permissions.deny` rule.

## cache-breaks (cache doctor)

For consecutive main-thread calls (subagents excluded) where the previous context was ≥ 2,000
tokens, a call that re-built ≥ 2,000 tokens while reading less than 20% of the previous context
from cache is a **cache miss**. Rebuilds right after a compaction are expected and skipped.

Reason, checked in order:

| Reason | Signal |
|---|---|
| `model-switch` | The model changed between the two calls |
| `instructions-edited` | An edit to `CLAUDE.md`, `AGENTS.md`, `.claude/settings*.json`, `.claude/rules/…`, `.mcp.json` happened in between |
| `expired` | More time passed than the cache TTL: 1 hour if the session's latest cache write went to the 1-hour cache (`ephemeral_1h_input_tokens`), otherwise 5 minutes |
| `prefix-changed` | None of the above: tools, MCP servers or a dynamic value early in the prompt changed |

Waste: `min(rebuilt, previousContext) × (cacheWritePrice − cacheReadPrice)`, using the 1-hour write
price (2× input) when the rebuild went mostly to the 1-hour cache, and the input price for providers
without a cache-write price.

## context-files

For each project folder and agent, measures the always-loaded files:

- Claude Code: `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, `~/.claude/CLAUDE.md`
- Codex: `AGENTS.md`, `~/.codex/AGENTS.md`
- Gemini CLI: `GEMINI.md`, `~/.gemini/GEMINI.md`
- OpenCode: `AGENTS.md`, `~/.config/opencode/AGENTS.md`

Above 2,500 tokens, the excess is charged at the cache-read price on every main-thread call in
that project. These files are measured as they are **now**, not as they were during the session.

## model-overkill

A session where every main-thread call ran on a premium-tier model, with ≤ 6 calls, ≤ 3,000
output tokens and ≤ 2 tool calls. Waste: actual cost minus the same tokens on a cheaper model
(Sonnet for Claude Code, a mini model for Codex). Always low or medium severity: it is a
suggestion, not a mistake.

## Writing a new detector

```js
// src/detectors/my-detector.js
export const id = 'my-detector';
export const title = 'Short human title';
export const description = 'One sentence for `tokray detectors`.';
export function detect(sessions, ctx) {
  // ctx.thresholds, ctx.claimed (Set of tool objects already explained)
  return [{ detector: id, severity, title, wastedUsd, wastedTokens, session, evidence: [], fix: '' }];
}
```

Register it in `src/detectors/index.js`, add a case to `tests/fixtures/build.js` and a test in
`tests/detectors.test.js`, and map an icon in `web/components/Icons.jsx`.
