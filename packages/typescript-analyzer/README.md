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
