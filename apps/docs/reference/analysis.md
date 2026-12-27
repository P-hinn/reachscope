# Analysis limits

## TypeScript and JavaScript

A virtual compiler host reads discovered source, manifests and local configurations.
The TypeChecker resolves binding declarations without requiring external libraries
to be installed. Named, default and namespace imports, common require patterns,
aliases, re-exports, barrels, type-only bindings, calls and references are supported.
Qualified members preserve their paths. Constant objects and tuples can be followed
locally under restricted conditions.

Multiple tsconfig files select resolver settings by file. Deeper directories and then
specialized configuration names win. Other source files stay visible. A deterministic
choice can miss alternate builds. Local workspace entry points are heuristic.
Bare module names identify external candidates without verifying actual installation
or exported values. No transitive dependency graph is constructed.

Discovery skips hidden paths, symlinks, installed dependencies, common build folders
and generated files. The per-file limit is 8 MiB. Type declaration files do not
generate observations. Even a clean scan can miss proxies, passed functions,
indirect dispatch, mutations and incomplete alias configurations.

## Vue 3

The official SFC and DOM parsers identify original script and template ranges.
The analyzer projects expressions, event bodies and local loop and slot scopes into
private TypeScript source. Script setup bindings, component tags, common static
Options API methods and returned setup aliases can be linked across blocks.

Source positions map to the original SFC, including decoded HTML character
references. A bare handler is a reference. A template with an explicit invocation
can yield a static call. Preprocessors, external blocks, complex setup returns,
mixins, dynamic component choices, injected helpers, CSS expressions and automatic
plugin-generated bindings are incomplete. Diagnostics may indicate these limits.

## Version and function context

An overlap compares a declared npm range with explicit versions and simple ordered
SEMVER events. Unsupported inputs can yield UNKNOWN. Package-level matches remain
visible even for disjoint declarations. A function comparison uses an exact exported
name in its affected block. Subpaths, package revisions and aliases may change the
meaning of a name. Inspect sources and application behavior separately.

Type-only exports remain type evidence across barrels. Promise methods on an
unawaited dynamic import cannot be classified as library methods. Computed keys
with non-literal operands, nested destructuring and object spreads can hide
additional uses even when the same export is recognized elsewhere.

For the opt-in v2 pass see [semantic analysis](./semantic). It adds bounded
value tracing and reports additional candidates. The original inventory
continues to use the rules described above.
