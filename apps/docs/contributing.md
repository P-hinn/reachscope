# Contribute

Start with the repository's contribution and security guides. Include a small,
harmless fixture for a missed binding or false positive. Observe the distinction
between ordinary regression tests and research results. Never add private source
trees or publish an unreviewed security report.

- Run `pnpm check` and `pnpm build` from the repository root.
- Replay the reference with `pnpm research:verify` and `pnpm research:v2:verify`.
  Run `pnpm research:v3:verify` for the active implementation and
  `pnpm research:v3:stress` for the extended incremental comparison.
  See [experimental evaluation](./research) for the scope of each test.
- Install the Chromium test runtime with `pnpm exec playwright install chromium`.
  Run `pnpm test:explorer` for explorer changes and `pnpm test:docs` for the
  documentation. Both browser tests run offline.
- For contract changes regenerate the JSON schemas and add migration tests.
- Cite data sources, record licenses and preserve UNKNOWN values.

Product code and public docs use English. Internal research records use German.
Record only time actually worked. The project has no automatic publishing workflow.
