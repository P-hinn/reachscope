# Usage and change impact

Build once with `pnpm build`. Run the CLI from the trusted workspace.
These commands take local source and declarations. No advisory database,
registry query or target installation is required.

## Walk through an upgrade

```sh
pnpm reachscope usage @demo/canvas examples/api-change
pnpm reachscope impact bridge.ts examples/api-change --symbol render
pnpm reachscope breaking-changes --before examples/api-change/before.d.ts --after examples/api-change/after.d.ts
pnpm reachscope migration examples/api-change --package @demo/canvas --before examples/api-change/before.d.ts --after examples/api-change/after.d.ts --format html --output migration.html
```

The example re-exports `draw` as `render`, destructures it as `paint` and
calls it in JSX. Start at `View.tsx:6:35`. The updated declaration expects
an options object and returns a promise. Check the argument and how the
component consumes the result. The removed `reset` appears as an event
handler reference. A handler reference does not establish a call.

## Limit an upgrade to one entry point

The entrypoint-upgrade example declares `palette` as `npm:@demo/colors@^1.0.0`.
Use the original export name `mix`, including when the consumer calls it as
`blend` inside a dynamic import callback.

```sh
pnpm reachscope usage @demo/colors examples/entrypoint-upgrade --symbol mix
pnpm reachscope usage @demo/colors/browser examples/entrypoint-upgrade --symbol mix
node apps/cli/dist/bin.js migration examples/entrypoint-upgrade --package @demo/colors/browser --before examples/entrypoint-upgrade/before.d.ts --after examples/entrypoint-upgrade/after.d.ts --offline --format json --fail-on-review
```

The second query selects the original import specifier `palette/browser`.
It locates `mix` at `client.ts:4:43` with code `IMPORT_CONTINUATION`. The
migration deliberately returns 3. Two tasks refer to that one location,
one for parameters and one for the return type. The full review includes the
unobserved removal of `reset` and the addition of `contrast`. The server and
root entry points have their own API surfaces and need their own comparison.

## Commands

All support terminal, JSON and standalone HTML. Use `--format json` for raw
decisions and `--output` for an exclusive new file. Paths are relative to the
scan root, with one-based lines and UTF-16 columns.

- `usage <package-or-entry> [directory] [--symbol <name>]` lists matching
  observations. A package includes its subpaths. A subpath selects that entry.
  Symbol filtering includes members such as `mix.preview` and retains ambiguous
  evidence. JSON keeps unattributed observations in `unresolved`.
- `impact <module> [directory] [--symbol <name>]` takes a project-relative
  path with an extension. Both slash styles are accepted. It follows reverse module edges,
  retaining one shortest route per consumer. Filtering is precise only for
  named first hops. A downstream dependency can be unrelated to the change.
- `breaking-changes [directory] --before <file> --after <file> [--package <name>]`
  compares local, self-contained external declaration modules. Supply the package
  or subpath to associate the corresponding entry with changed exports. A file must be a regular
  .d.ts, .d.mts or .d.cts file up to 8 MiB. Use `export {};` for an empty surface.
- `migration [directory]` requires the same flags and `--package`. Its JSON
  `tasks` are change rows for review. `review` retains additions, unobserved
  exports and ambiguous evidence. Multiple changes may share a source location.
  Tasks exclude information-only changes and rows classified `NOT_OBSERVED`.
  Unresolved evidence may still require review. `--fail-on-review` is opt-in.
  See [exit codes](./cli#exit-codes) for precedence.

The checker enumerates public exports, including callable CommonJS `export =`
assignments. In CLI reports a value becoming type-only produces `VALUE_EXPORT_REMOVED`.
The reverse produces `VALUE_EXPORT_ADDED`. A separate `SHAPE_CHANGED` row can
accompany the value change. Function comparisons cover arity, the explicit
`this` receiver, parameter types, optional and rest parameters, generics,
return types and overload counts. Callable variable types can be parenthesized.
A change between `const`, `let` and `var` affects the reported shape.

The comparator uses bound identifiers for function parameters and generics,
including in nested callbacks. A consistent rename in a type predicate or a
generic constraint does not produce a change. String literal quote style is
ignored. Printed signatures keep their original names. Overloads are paired
by order. External re-exports in the declaration file are rejected.

If only the value disappears and all matching sites provide explicit named
type-only evidence, a complete scan keeps the change in `review` as
`INFORMATION` with `basis: "TYPE_ONLY_EVIDENCE"`. A type-shape change remains
actionable. Diagnostics, unattributed sites and possible value imports
prevent this downgrade.

## Trace a change behind a local type

```sh
pnpm reachscope migration examples/indirect-change --before examples/indirect-change/before.d.ts --after examples/indirect-change/after.d.ts --package @demo/jobs --offline
```

The two declarations print the same signature, `run(input: Input): void`.
The field `Options.enabled` changes from a string to a boolean. The CLI
reports `PARAMETERS_CHANGED` for `run` and locates the aliased call at
`app.ts:3:1`. The two positions next to `Input → Options` point to the changed
declaration name in the before and after snapshots.

The optional JSON array `typeEvidence` has one witness per directly referenced
local type. Each entry contains `reference`, `changed` and one-based `before`
and `after` positions. A missing declaration part has a null position.
ReachScope follows identifier references to top-level aliases, interfaces,
classes and enums. When several changes are reachable, the graph records one
nearest witness per reference. Namespace-qualified names, declarations in
other files, alias equivalence, merged declaration order and the actual
effect of a structural change on assignability still require review.
A migration task can be useful even when an application continues to compile.

## Interpreting a decision

| Quality          | Interpretation                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| CONFIRMED_STATIC | A binding, value path or import edge is visible under the static model. Check the state and kind, especially for type-only evidence. |
| PROBABLE         | Observed arguments agree on an origin, but the callable may have additional callers.                                                 |
| POSSIBLE         | Alternatives compete or a dependency edge is indirect. The reported candidate may be incomplete.                                     |
| UNKNOWN          | A write, escape, dynamic lookup or unresolved binding prevents a unique decision.                                                    |
| NOT_OBSERVED     | No matching value evidence in scope. Review diagnostics and exclusions.                                                              |

These are categories. No probability is assigned. Each site has a code and
reason. Only confirmed static calls count as calls in the strict benchmark.
Source parsing and evidence never demonstrate runtime execution.

## Adapters and limits

TypeScript and JavaScript use the existing virtual compiler host. JSX and TSX
share checker resolution and treat imported component tags as references.
The React label denotes JSX syntax. Vue uses the official SFC and template
compilers with source mapping. Nuxt reuses Vue for explicit bindings. A Nuxt
config filename or pages/layouts convention is a heuristic. Virtual imports
remain unresolved without generated mappings. No framework config is executed.

The Svelte projection handles script blocks, simple brace expressions
and nested `{#if}`, `{:else if}` and `{:else}` branches. Comments and styles
are skipped. Scoped blocks such as `{#each}` and `{#await}`, multiple scripts,
some directives, nested JavaScript braces and malformed blocks can lead to
`SVELTE_SCOPE` with the template omitted. This adapter does not implement the
Svelte compiler. Review diagnostics alongside the remaining script observations.

### How to read a trace

- `STABLE_REQUIRE` identifies a CommonJS binding with one initializer and no
  detected reassignment. An unmodified `let` or `var` can qualify.
- `IMPORT_CONTINUATION` covers the first inline fulfillment callback of a
  literal dynamic import, either directly or via stable local `const` promise
  aliases. Arbitrary promise chains and rejection handlers are outside this rule.
- `OBSERVED_ARGUMENT` records agreeing arguments, including through destructuring
  and local overload implementations. `MULTIPLE_ARGUMENTS` retains alternatives
  when callers disagree or omit an argument. Neither proves execution.
- `WRITE_OR_ESCAPE` and `OPAQUE_OVERRIDE` record conflicting writes, possible
  mutations through aliases and potential overrides. Shallow copies can still
  share nested values. Unshadowed intrinsic identity and boolean checks are
  modeled as reads. Runtime replacement of globals is outside the static model.
- `NUXT_AUTO_IMPORT` identifies unresolved uses of `#imports` or `#app`. A local
  path mapping can resolve a real source edge. Implicit auto-import generation
  and plugin-provided bindings are outside the projection.

The value trace allows 24 levels and 256 visits per candidate. Computed keys
are restricted to bounded literals, constant references, addition and simple
template strings. Review [analysis limits](./analysis) for workspace resolution.

## Programmatic use

```ts
import { Session, analyzeUsage, compareApi, review, selectUsage } from '@reachscope/core/semantic';
import { semanticSchema } from '@reachscope/shared/semantic';

const files = { 'app.ts': "import {run} from 'lib'; run(1)" };
const evidence = semanticSchema.parse(analyzeUsage(files));
const matches = selectUsage(evidence, 'lib', 'run');
const changes = compareApi('export function run(n: number): void;', 'export {};');
const affected = review('lib', changes, evidence);
const session = new Session();
session.update(files);
const next = session.update({ 'app.ts': 'export {};' });
```

The two-argument `compareApi` returns `ApiChange[]` and keeps the original
set of change codes. It reports a change in value availability as
`SHAPE_CHANGED` with `valueChange.code`. If the declaration itself also
changed, `valueChange.shapeAlsoChanged` is true. This keeps a separate type
change actionable for a consumer using only a type. To get separate rows
like the CLI, request `DetailedApiChange[]` with the third argument.

```ts
import { compareApi } from '@reachscope/core/semantic';

const before = 'declare class Box { x: number } export { Box };';
const after = 'declare class Box { x: number } export type { Box };';
const compact = compareApi(before, after);
const detail = compareApi(before, after, { valueExports: true });
// Both identify VALUE_EXPORT_REMOVED through different fields.
const same = compact[0]?.valueChange?.code === detail[0]?.code;
```

## Updating a session

Pass the complete current file map to each update, omitting deleted files.
The session retains only the previous generation in memory. An unchanged
snapshot skips rebuilding the graph. Reports and file lists can be modified by
the caller without affecting subsequent results. It recomputes
connected import components when their file contents or membership change.
A single program processes the invalidated groups. The session can share a
root manifest while accounting for directory entries, private imports and
scan-wide absence evidence.
Complex configuration, SFCs, dynamic loaders and declarations can force
a single group. Compare `next.report` to `analyzeUsage` for a clean control.
The cache key includes text and relative paths. Reuse does not imply a
speedup. No cache is written to the project.

## Reproduction

`benchmark --framework` uses development and regression families.
`benchmark --validation` separates a later transfer set from previously
inspected validation families. `benchmark --incremental` uses regression
and stress inputs. JSON includes per-case predictions, reasons, equality,
partial reuse, framework groups and label counts. Exit 2 signals divergence.
Use `pnpm research:v3:verify` for the active implementation and
`pnpm research:v3:stress` for extended edit sequences. Run
`pnpm research:v3:profile` separately for local timings. The v1 and v2
verification commands replay the historical implementation. See the
[experimental evaluation](../research) for results and limitations.
The original benchmark commands and inventory contracts remain available.
