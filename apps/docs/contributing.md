# Contribute

Start with the repository's contribution and security guides. Include a small,
harmless fixture for a missed binding or false positive. Observe the distinction
between ordinary regression tests and research results. Never add private source
trees or publish an unreviewed security report.

- Run `pnpm check` and `pnpm build` from the repository root.
- Run `pnpm research:verify` for analyzer and benchmark changes.
- For UI changes install the Chromium test runtime with
  `pnpm exec playwright install chromium` and run `pnpm test:explorer`.
- For contract changes regenerate the JSON schemas and add migration tests.
- Cite data sources, record licenses and preserve UNKNOWN values.

Product code and public docs use English. Internal research records use German.
Record only time actually worked. The project has no automatic publishing workflow.
