# Contributing to ReachScope

Start with [the plan](PLAN.md), [roadmap](ROADMAP.md) and the
[decision records](documentation/decisions). Use [private reporting](SECURITY.md)
for sensitive security issues. Please minimize reproductions to harmless local
fixtures and omit private source, paths, credentials and customer records.

Please read the [code of conduct](CODE_OF_CONDUCT.md). The [support guide](SUPPORT.md)
covers usage questions, bug reports and corrections to advisory data.

## Choose a contribution

Small documentation fixes, regression fixtures and independently annotated
synthetic cases are welcome. For changes to public contracts, scoring or the
scope of an analyzer, describe the proposal and trade-offs in an issue first.
Check existing issues and [planned work](ROADMAP.md) to avoid duplication.

Create a topic branch from the latest main branch in a checkout you can write
to. If you use a fork, target the upstream main branch in your pull request.
Keep unrelated changes in separate pull requests.

## Set up the workspace

Use Node.js from `.node-version` and the pnpm version pinned in `package.json`.
Run commands at the repository root. Install dependencies only for ReachScope.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm research:verify
pnpm research:v2:verify
pnpm research:v3:verify
```

The first two research commands replay the historical implementation.
The third runs today's code and checks its results against the v3 archive.
Use `pnpm research:v3:stress` for the larger session test and
`pnpm research:v3:profile` for local timings. Use `pnpm research:v3:memory`
for isolated memory measurements in fresh processes.
Read [ADR 8](documentation/decisions/0008-replay.md) before changing an
analyzer or a file shared with the historical implementation.

`pnpm check` builds the CLI and libraries, runs Vitest, type checks the workspace
and scripts, runs ESLint and checks Prettier output. `pnpm build` also produces
the local documentation and standalone explorer. For UI work, install the
Playwright browser once using `pnpm exec playwright install chromium`. Run
`pnpm test:explorer` for the standalone app and `pnpm test:docs` to check the
[built guides, links and search](apps/docs/README.md). Both checks run offline.
Use `pnpm release:verify` to check distribution artifacts. On a fresh machine
follow the [cache preparation instructions](documentation/release/README.md#build-and-inspect).
Use `pnpm release:verify --compare-reports` for the extended CLI comparison
between the workspace and the extracted kit.

## Make a focused change

1. Write a regression test for a missed or spurious binding before changing the
   resolver. Assert the package, original symbol, state, location and reason.
   Include a negative control where possible.
2. Keep strict TypeScript, named workspace dependencies and ESM imports. Relative
   imports in emitted code end in `.js`. Browser consumers use the contract-only
   exports. Keep network and filesystem behavior explicit.
3. For contract changes run `pnpm schema` and review both JSON Schema and Zod
   validation. Persisted changes require migrations, read-only failure tests,
   a round trip and a conflict example.
4. For advisory changes cite the structured source and exact field paths. Record
   the license and attribution separately. Regenerate the reviewed sample with
   `pnpm seed`. Preserve unknowns and conflicting evidence. Do not derive function
   names from prose, exploit examples or patches.
5. Update the public guide, changelog and relevant decision record. Keep source,
   comments and public documentation in English. Internal research documents use
   German. Never estimate entries in the manual time log.

## Protect the experiment

Treat frozen data and archived decisions as historical records. A changed input,
label or method needs a versioned comparison and a note about the prior result.
Do not rewrite expected outcomes to fit predictions. Compare initial and revised
runs separately, including failures and abstentions. Review the
[methodology](research/METHODOLOGY.md) before preparing new measurements.
Tests and UI improvements alone are ordinary engineering work.
For a mismatch, open a [reproducibility report](https://github.com/P-hinn/reachscope/issues/new?template=research_reproduction.md)
with the relevant case ID, commit and a minimal comparison.

## Submit for review

Use short English commit messages. Run `pnpm run format` for formatting and
review the diff before committing. Link a relevant issue or research protocol
when one exists. Include the failing and passing examples for an analyzer fix.

Explain the observed behavior, scope of the change, limitations, commands run and
platforms actually checked. Keep generated builds, local reports, SQLite files,
caches and secrets out of the change. Contributions to the program are accepted
under [Apache-2.0](LICENSE). Data contributions need separately documented reuse
rights. Release approval is independent of code review.
