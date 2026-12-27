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
