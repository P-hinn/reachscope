# ADR 8 · One compiler pass and reproducible comparisons

Accepted for the local development version. This supersedes the separate
compiler programs and unchanged source layout in [ADR 7](0007-semantic.md).
The inventory remains v1 and the semantic result remains v2. The experiment
number v3 describes a method comparison and has no bearing on the report
schemas.

## Decision

Use one discovered file map, virtual compiler host, program, type checker
and resolver per semantic scan. Build the basic observations, trace indirect
sites in the same program, then finalize coverage once. A session groups
potentially connected sources using compiler resolution. It batches changed
groups into a program and recomputes coverage after merging their reports.
A change to the set of connected files invalidates the affected groups.
Uncertain grouping falls back to larger groups or a complete pass.
The session stores exact input text and returns copies of cached results.

Source paths stay relative to the project. Original package specifiers are
evidence. The resolved package and subpath together identify a declaration
entry. A package-wide search spans subpaths, while a declaration review
compares one entry at a time. An ambiguous reference retains its uncertainty.
The analyzer never needs to open a target build directory.

## Alternatives and costs

Freezing production code would prevent fixes in the inventory and keep two
expensive programs alive per semantic scan. Updating historical hashes would
erase the comparison. Checking out an old revision at run time would exclude
source archives and shallow clones. A separately built binary would obscure
the source under test.

Instead, keep a SHA-256 manifest of the historical ReachScope inputs and
only duplicate files that differ from that revision. This costs repository
space and makes changes to shared reference files explicit. Before editing
one, copy its exact original bytes to the corresponding relative path in
`research/benchmarks/reference/`. Leave the manifest and original results
untouched. The replay helper verifies the files, transpiles the selected
ReachScope libraries in a temporary directory, links installed dependencies
and removes the directory after the run. It never evaluates analyzed projects.
The reference shares the pinned toolchain. A future toolchain upgrade must
check replay compatibility separately.

## Verification

Run `pnpm research:verify` and `pnpm research:v2:verify` to check the
historical implementation. Run `pnpm research:v3:verify` to check the
active implementation, archived deltas, source sites, declaration pairs
and stateful edits. The longer `pnpm research:v3:stress` compares complete
reports on more edit streams. Version further method changes separately.
Use `pnpm research:v3:profile` to measure both implementations locally.
Timing and memory samples are observations and do not gate correctness.

Revision 3.1 uses the same fixtures and detailed change codes as v3. The
two-argument library call retains the earlier code union. The verifier pins
the whole-file digests of both revisions and checks that every deterministic
payload is identical after substituting only the method identifier. The
[reproduction instructions](../../research/benchmarks/v3.1/README.md) include
a patch to restore the previous experiment in a disposable copy. Further
changes to predictions require their own measured results.
