# Phase 7 · Release preparation

Finished the English contributor, private reporting, installation, example and
release guides. The eight libraries and the CLI now have descriptions, source
directories, checked exports and exact packed dependency versions. The release
workflow is local. No tag, upload or deployment was created.

## Findings during integration

- Additional negative controls exposed false call evidence through erased exports,
  competing star exports and methods on an unawaited import promise. Added
  regressions and preserved uncertainty. Tied advisory variants and unresolved
  modules no longer support an absence observation for a function.
- A partially identified OSV package originally caused the record batch to fail.
  Keep it as unassigned. Label blocks with missing function information even
  where another block has explicit names.
- Scoped reports now use indexed package selection in a consistent read transaction.
  A timestamp with more than nine redundant fractional digits previously hid a
  same-instant conflict. Normalize trailing zeroes before comparing instants.
- A separate 24-project position study retained three misses. No method tuning
  followed that measurement. Its protocol, observations and limitations are in
  the German research archive.
- A fresh source copy in a path containing a space built from a frozen offline
  install with populated pnpm caches. A second test cleared only the temporary
  metadata cache. Offline pnpm resolution failed despite available package files.
  A normal frozen install appeared to repopulate it locally. Added a preinstalled local kit for
  completely offline users and tested the extracted CLI with Node alone.
- VitePress warned about an inherited ES2024 emit target. ES2022 produced the
  same bytes for all 28 compiled Node modules while avoiding that warning.
  The project retains the ES2024 library declarations and Node 26 requirement.

## Local verification

On macOS arm64 with Node 26.15.1 and pnpm 12.31.0, all 79 tests passed across
ten test files. Type checking, ESLint, Prettier, eleven builds, schema and seed
regeneration, and six deterministic result comparisons passed. The isolated
consumer passed strict TypeScript compilation, Node ESM imports, CLI invocation,
SQLite, Vue and both benchmark comparisons. The extracted kit included 30
packages with license files. Offline Chromium exercised nine views at five
widths, both themes, local CLI output, keyboard interactions and automated
accessibility checks. No external browser requests were observed.

These results cover the local macOS environment. Automated accessibility
checks do not establish complete accessibility coverage.

## Repository handoff

The maintainer authorized a push of the reviewed source to the existing main
branch. Public visibility, package publication and deployment remain separate.
The repository guide now includes a two-line inventory extract, the sample Vue
dashboard, support routes and citation instructions. Issue forms distinguish
software defects, corrections to public data, proposals and replication findings.
Generated runtime archives, databases and private scans stay outside the source tree.

The [first hosted run](https://github.com/P-hinn/reachscope/actions/runs/51982274299)
passed the tests, build and research comparisons on Linux, macOS and Windows.
All three runners then failed with `ERR_PNPM_NO_OFFLINE_META` while resolving
the temporary consumer lock. An isolated empty cache reproduced the failure
locally. Added an explicit preparation option for missing registry metadata.
With that cache the preparation run and a subsequent offline run produced
byte-identical consumer lockfiles. Both extracted kits passed their Node-only
checks.

The [next run](https://github.com/P-hinn/reachscope/actions/runs/51983071518)
passed on Linux and macOS. The Windows job populated a store on the checkout
drive, then failed with `ERR_PNPM_NO_OFFLINE_TARBALL` in the temporary consumer.
Pass the workspace store explicitly to each isolated install. Keep the
temporary consumer outside the checkout so it cannot inherit local modules.
