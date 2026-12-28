# @reachscope/core

`analyzeFiles` and `analyzeProject` expose inventory generation. `assess(inventory,
currentRecords, source?)` returns a validated report including all named package matches
and unknown-package records. `reportSchema.parse(value)` validates report JSON.
Exact case-sensitive symbol matching is scoped by package and affected block.
A string match does not establish semantic identity or reachability.

`compareRange(declaration, affected)` returns OVERLAP, DISJOINT or UNKNOWN.
It handles explicit npm versions and ordered SEMVER introduced/fixed/last_affected
events. Unsupported formats, Git ranges, prereleases and limits may yield UNKNOWN.
The result describes declared ranges. No package installation is inferred. Every
matching advisory stays visible regardless of this label or its withdrawal status.

For indexed data, pass `assess(inventory, selected.records, 'LOCAL_DATABASE',
selected.total)` with a database package snapshot covering the entire inventory.
Missing observations are UNKNOWN when a conflicting variant, an unresolved
package or diagnostics prevent even a scoped absence observation.

Use the separate `@reachscope/core/semantic` export for v2. `analyzeUsage(files)`
and `usageProject(directory)` produce sites and diagnostics. Pass the full file
map to `new Session().update(files)` on successive edits. `compareApi(before, after)`
takes declaration text. `review(packageName, changes, analysis)` maps changes
to usage evidence. `impactProject(directory, module, symbol?)` reports consumer
paths. Only matching source bindings are confirmed. Compatibility requires review.

`selectUsage(analysis, entry, symbol?)` returns `sites` and `unresolved`.
A package query includes all its subpaths. A subpath query and declaration
reviews target only that entry. Explicit npm aliases preserve the original
source specifier. Inspect `analysis.diagnostics` before relying on coverage.

`impact(files, module, symbol?, options?)` returns paths. Use
`analyzeImpact(files, module, symbol?, options?)` to include diagnostics.
For multi-file framework scans use `usageProject` and `impactProject`.
A session consumes complete snapshots, treats missing keys as deletions
and returns `report`, `recomputed` and `reused`. The cache is in memory.

For changes behind a local type, `compareApi` can include `typeEvidence`
with a direct reference, a changed declaration and its old and new locations.
The review keeps a value-only removal as information when all sites show
explicit named type-only bindings and coverage is complete. A change to
the type itself can still require a migration. Check `quality`, `action`
and the actual sites together.

The two-argument `compareApi` preserves the original change code union.
Inspect `SHAPE_CHANGED` rows for optional `valueChange.code` and
`valueChange.shapeAlsoChanged`. Use `compareApi(oldText, newText, { valueExports: true })`
to receive separate `VALUE_EXPORT_ADDED` and `VALUE_EXPORT_REMOVED` rows as
in the CLI. Both representations work with `review`.
