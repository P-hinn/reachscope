# @reachscope/typescript-analyzer

`analyzeProject(directory, options?)` reads a tree. `analyzeFiles(relativeFileMap,
options?)` analyzes an in-memory project. Both return Inventory v1. The optional
`projectVue` function maps virtual TypeScript offsets to source offsets.
`progress` receives stage names. `exclude` accepts forward-slash glob patterns for
filesystem discovery. No target code, compiler plugins or lifecycle scripts run.

Declaration files can help resolve module paths and never emit observations. Built-ins
are excluded. The analyzer follows named, default, namespace, CommonJS, destructured,
type-only and re-exported bindings through the TypeChecker. It can operate before a
target installation. Bare specifiers identify external packages by syntax, without
confirming presence or export validity. The specifier retains package subpaths.
A default binding is called `default`, a whole module `*` and a member uses dot notation.

See the compiler decision record for discovery boundaries, heuristic cases and limits.

A type-only re-export stays erased across local namespace and barrel edges.
Unawaited dynamic imports are promises. A promise's methods do not establish
library calls. After an explicit await, a literal module specifier can supply
a namespace binding. Unresolved callback dispatch stays uncertain.

Use `@reachscope/typescript-analyzer/semantic` for `semantic(files, options?)`,
`compareApi`, `review`, `selectUsage`, `impact` and `analyzeImpact`.
The semantic pass can trace literal imports through a direct fulfillment
callback. Callback injection without a unique binding remains uncertain.
The optional `projectSvelte` hook shares the Vue projection contract.
`virtualModules` retains unresolved framework imports as unknown evidence.

`components(files, rootManifest?)` groups possibly connected inputs.
The second argument supplies root package JSON text when it is stored
separately. `finalizeSites(sites)` reconciles declaration coverage after
combining groups. Prefer `Session` from `@reachscope/core/semantic` to
manage invalidation and framework adapters.

Local TypeScript and JavaScript configuration families can supply different
path mappings. At equal depth and base status, a JavaScript consumer prefers
`jsconfig`, a TypeScript consumer prefers `tsconfig`. Explicit file lists can
name original framework files. See the analysis guide for selection rules.

`compareApi` traces local named type references through recursive definitions
and inheritance. A changed helper may affect a public parameter, return,
generic or shape even when the printed type name is unchanged. For each
direct reference `typeEvidence` can identify one changed declaration and its
one-based UTF-16 positions in both snapshots. Type checking across arbitrary
external modules is outside this comparison.

The existing two-argument API returns `ApiChange[]`. Changes in runtime
availability appear as metadata on `SHAPE_CHANGED`. Pass
`{ valueExports: true }` as the third argument for `DetailedApiChange[]`
with dedicated value export codes. `review` accepts both representations.
