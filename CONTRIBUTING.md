# Contributing to tokray

Thanks for helping people waste fewer tokens.

## Ground rules

- **Zero runtime dependencies.** Anything in `src/` and `bin/` uses only Node built-ins (Node 18+).
  React, react-icons and esbuild are dev-only and bundled at build time.
- **Every behaviour change has a test** in `tests/` (Node's built-in `node:test`).
- **Local only.** No network calls, ever.
- **Estimates must be explainable.** If a detector reports money, document the formula in
  `docs/detectors.md`.

## Setup

```bash
git clone https://github.com/karthikrshet/tokray && cd tokray
npm test          # no install needed
npm run demo      # run every command on sample transcripts: npm run demo -- fix
```

Only if you change the dashboard (`web/`) or the card icons:

```bash
npm install
npm run build:ui  # regenerates src/dashboard/assets/* and src/wrapped/icons.js
```

CI fails if those generated files are stale (`npm run check:ui`).

## Adding an agent

1. Add `src/parsers/<agent>.js` that returns sessions in the shape documented in `src/session.js`.
2. Register it in `src/parsers/index.js` (`SOURCES`).
3. Add realistic rows to `tests/fixtures/build.js` and tests in `tests/parsers.test.js`.
4. If the agent has always-loaded instruction files, add them to `FILES_BY_AGENT` in
   `src/detectors/context-files.js`.

Never commit real transcripts: they contain prompts and code. Build synthetic ones in the fixture builder.

## Adding a detector

See [docs/detectors.md](docs/detectors.md#writing-a-new-detector).

## Commits and PRs

- Conventional commits: `feat(detectors): …`, `fix(parser): …`, `docs: …`.
- Keep PRs focused. Run `npm run check` before pushing.

## Releasing

1. Bump `version` in `package.json` and add a `CHANGELOG.md` entry.
2. Write the release description in `docs/releases/vX.Y.Z.md` (the first line is the title).
3. Merge to `main`. The Release workflow creates the `vX.Y.Z` tag and GitHub release, and publishes to
   npm when the `NPM_TOKEN` secret is set.

Dependabot PRs that touch React or react-icons need `npm run build:ui` committed on the branch, or the
"UI bundle is up to date" check fails.
