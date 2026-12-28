# Analysis limits

## TypeScript and JavaScript

A virtual compiler host reads discovered source, manifests and local configurations.
The TypeChecker resolves binding declarations without requiring external libraries
to be installed. Named, default and namespace imports, common require patterns,
aliases, re-exports, barrels, type-only bindings, calls and references are supported.
Qualified members preserve their paths. Constant objects and tuples can be followed
locally under restricted conditions.

The resolver reads local `tsconfig.json` and `jsconfig.json` families from the
source map, including local `extends`, `files`, `include`, `exclude` and `paths`.
These settings choose module resolution for each consumer. The scan can still
observe sources outside the compiler's build inputs. A deeper matching config
takes precedence. At equal depth a non-base config wins, then the matching
language family, then a specialized config, then the last path in lexical order.
For example, adjacent `app.jsx` and `app.tsx` may use different aliases. Framework
files can appear by original name in `files`. A deterministic choice can miss
alternate builds. Local workspace resolution checks package
names, explicit npm aliases, matching export keys and single-wildcard patterns.
With explicit source and output roots the compiler can map an output path back
to its source. ReachScope never builds or loads the output. Conflicting package
names, divergent conditions and inaccessible subpaths can remain unresolved.
Inspect diagnostics before drawing conclusions about missing calls.
Bare module names identify external candidates without verifying actual installation
or exported values. No transitive dependency graph is constructed.

Discovery skips hidden paths, symlinks, installed dependencies, common build folders
and generated files. The per-file limit is 8 MiB. A larger source produces a
`READ_ERROR` diagnostic. Other files are still analyzed. Use
`--fail-on-diagnostics` to return 2 after writing the partial report.
Type declaration files do not generate observations. Even a clean scan can miss proxies, passed functions,
indirect dispatch, mutations and incomplete alias configurations.

## Vue 3

The official SFC and DOM parsers identify original script and template ranges.
The analyzer projects expressions, event bodies and local loop and slot scopes into
private TypeScript source. Script setup bindings, component tags, common static
Options API methods and returned setup aliases can be linked across blocks.
For example, a local constant alias of an imported formatter can be exposed
as a returned setup property. A parameter with the same spelling shadows
the import. Competing returns, writes and opaque spreads can prevent a match.

Source positions map to the original SFC, including decoded HTML character
references in event handlers, interpolations and loop expressions. The mapping
uses UTF-16 offsets for both the original and decoded forms. An entity in a
loop's binding pattern can shift the start of its iterable expression. A
bare handler is a reference. A template with an explicit invocation
can yield a static call. Preprocessors, external blocks, complex setup returns,
mixins, dynamic component choices, injected helpers, CSS expressions and automatic
plugin-generated bindings are incomplete. Diagnostics may indicate these limits.

## Version and function context

An overlap compares a declared npm range with explicit versions and simple ordered
SEMVER events. A common stable version must satisfy a complete range branch
and the affected interval. For example, `>1.0.0 <1.0.2` and an affected
interval starting at `1.0.2` are disjoint. Unsupported or empty affected
intervals can yield UNKNOWN. Package-level matches remain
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
