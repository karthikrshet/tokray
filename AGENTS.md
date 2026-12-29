# tokray: notes for coding agents

- Zero runtime dependencies in `src/` and `bin/` (Node 18+ built-ins only). React/react-icons/esbuild are dev-only.
- `src/dashboard/assets/*` and `src/wrapped/icons.js` are generated: edit `web/` and run `npm run build:ui`.
- Every behaviour change needs a test in `tests/`. Run `npm run check` before finishing.
- Never add network calls. Never commit real transcripts; extend `tests/fixtures/build.js`.
- Detector formulas are documented in `docs/detectors.md`; keep them in sync.
- Keep this file short: it is loaded on every agent call (`npx github:karthikrshet/tokray ci` checks it).
