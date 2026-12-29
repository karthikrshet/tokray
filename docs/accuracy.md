# How accurate is tokray?

tokray reports two kinds of numbers. They deserve different amounts of trust.

| Number | Source | Accuracy |
|---|---|---|
| Token counts per call (input, output, cache write, cache read) | Copied from the usage your agent logged for each API response | **Exact**, after de-duplication (see below) |
| Spend | Token counts × public API list prices (1-hour cache writes at 2× input, 5-minute at 1.25×) | **Estimate.** Off if you have discounts, batch pricing, or a model priced differently than `src/lib/pricing.js`. On a subscription, use `--plan subscription` to see shares of usage instead |
| Tool-result size | Characters ÷ 4 | **Estimate**, usually within ±25% for code and English |
| Waste per finding | Formulas in [detectors.md](detectors.md) | **Estimate** of what a better-scoped call would have cost. Treat it as a ranking of what to fix first, not an invoice |

## Pitfalls tokray handles

- **Claude Code duplicates usage.** Each content block (text, tool call) is logged as its own line,
  and every line repeats the full `usage` of the response. Summing lines over-counts 2–3×. tokray
  counts each `message.id` once (`tests/parsers.test.js` covers it).
- **Codex counts cached input inside `input_tokens`**, and sometimes logs the same `token_count`
  twice. tokray splits cached tokens out and skips repeated events.
- **Gemini CLI** reports `cached` inside `input`, and `thoughts` separately. tokray treats cached as
  cache reads and bills thoughts as output.
- **1-hour cache.** Claude Code logs `cache_creation.ephemeral_1h_input_tokens`. tokray prices those writes
  at the 1-hour rate and uses a 1-hour TTL when deciding whether an idle gap explains a cache miss.
- **Time windows.** `--since` counts only calls inside the window, so a session resumed today does not
  pull months of older calls into the report.
- **Subagents** (Claude `isSidechain`, OpenCode child sessions) are counted in spend but kept out of
  the cache doctor, because they have their own cache.

## Check it against your bill

1. Pick a closed period, e.g. last week, and use only the API key or account your agent used.
2. Run:

   ```bash
   npx github:karthikrshet/tokray scan --agent claude --since 2026-11-23 --json > tokray.json
   node -e "const r=require('./tokray.json').totals; console.log({input:r.input, output:r.output, cacheWrite:r.cacheWrite, cacheRead:r.cacheRead, usd:r.usd.toFixed(2)})"
   ```

3. Compare token totals with your provider's usage page for the same dates (Anthropic Console →
   Usage, OpenAI Platform → Usage). Token counts should match closely. Dollar amounts match only if
   your prices equal list prices; set yours with `TOKRAY_PRICES` (see the README).

Expected differences:

- Calls made outside the agent (other apps on the same key) appear only in the provider's numbers.
- Sessions the agent deleted or never wrote (crashes, cleanup after 30 days) appear only in the provider's numbers.
- Time zones: tokray uses the timestamps in the logs (UTC); consoles may group days in your local time.

## Share your comparison

If you check tokray against a real bill, please open an issue with the percentage difference per token
type (no prompts or code needed). Published comparisons will be listed here.
