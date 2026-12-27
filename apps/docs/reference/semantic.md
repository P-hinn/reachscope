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

## Commands

All support terminal, JSON and standalone HTML. Use `--format json` for raw
decisions and `--output` for an exclusive new file. Paths are relative to the
scan root, with one-based lines and UTF-16 columns.

- `usage <package> [directory]` lists all matching observations. Review
  `unresolved` separately. Those entries have no reliable package identity.
- `impact <module> [directory] [--symbol <name>]` takes a project-relative
  path, including extension and forward slashes. It follows reverse module edges,
  retaining one shortest route per consumer. Filtering is precise only for
  named first hops. A downstream dependency can be unrelated to the change.
- `breaking-changes [directory] --before <file> --after <file> [--package <name>]`
  compares local, self-contained external declaration modules. Supply the package
  to associate root imports with changed exports. A file must be a regular
  .d.ts, .d.mts or .d.cts file up to 8 MiB. Use `export {};` for an empty surface.
- `migration [directory]` requires the same flags and `--package`. Its JSON
  `tasks` are change rows for review. `review` retains additions, unobserved
  exports and ambiguous evidence. Multiple changes may share a source location.

The checker enumerates exports and TypeScript prints normalized declarations.
Function comparisons cover arity, parameter type, optionality, rest, generic
parameters, return types and overload counts. Overloads are paired by order.
Other declarations receive a shape comparison. Parameter renames alone are
ignored for functions. Changes can be backwards compatible. Type aliases,
declaration merging, reordered overloads, module augmentation, deep imports
and conditional exports need manual review. External re-exports are rejected.
The method does not compute assignability or prove that a build will fail.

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

The experimental Svelte adapter handles simple script blocks and flat
brace expressions by mapping offsets into a virtual source. It skips complex
scopes with a diagnostic. It is not a Svelte compiler. Module context,
preprocessors, embedded braces and directives can cause misses or erroneous
attribution. A path ending in .svelte.vue is reserved. Project-wide heap
effects, arbitrary injection containers, dynamically loaded plugins and
promise chains remain open problems. The value trace is bounded to 24 levels
and 256 visits per candidate.

## Programmatic use

```ts
import { Session, analyzeUsage, compareApi, review } from '@reachscope/core/semantic';
import { semanticSchema } from '@reachscope/shared/semantic';

const files = { 'app.ts': "import {run} from 'lib'; run(1)" };
const evidence = semanticSchema.parse(analyzeUsage(files));
const changes = compareApi('export function run(n: number): void;', 'export {};');
const affected = review('lib', changes, evidence);
const session = new Session();
session.update(files);
const next = session.update({ 'app.ts': 'export {};' });
```

Pass the complete current file map to each update, omitting deleted files.
The session retains only the previous generation in memory. It recomputes
connected import components when their file contents or membership change.
It can share one root manifest, merging absence evidence across components.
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
Use `pnpm research:v2:verify` to check the archive, including independent
source anchors, and `pnpm research:v2:profile` for separate local measurements.
The original benchmark commands and inventory contracts remain available.
