# <img src="apps/docs/public/reachscope.svg" width="32" height="32" alt=""> ReachScope

**Find the TypeScript and JavaScript callers affected by an API change.**

ReachScope traces external APIs through imports, aliases, local values and
component expressions. Compare two local declaration files, inspect migration
work and follow internal dependencies back to consumers. Scans run locally
without installing or executing the target project. Reviewing published
advisories is an optional application of the inventory.

[Quick start](#quick-start) · [CLI reference](apps/docs/reference/cli.md) ·
[Research](#reproduce-the-research) · [Contributing](CONTRIBUTING.md) ·
[Security](SECURITY.md) · [Apache-2.0](LICENSE)

> **Experimental · 0.1.0, unreleased.** A static call does not prove execution.
> Missing observations or incomplete advisory data cannot establish safety.
> Review the original advisory and the versions actually installed.

## Quick start

Use [Node.js](https://nodejs.org/) 26 LTS (tested with 26.15.1) and
[pnpm](https://pnpm.io/installation) 12.31.0. Run these commands in a terminal
with access to the repository.

```sh
git clone https://github.com/P-hinn/reachscope.git
cd reachscope
pnpm install --frozen-lockfile
pnpm build
pnpm reachscope doctor --offline
pnpm reachscope usage @demo/canvas examples/api-change --offline
pnpm reachscope inventory examples/typescript-project --offline
```

The first install normally downloads ReachScope's dependencies. If pnpm has
cached the packages and registry metadata, add `--offline` to the install.
For the CLI alone, `pnpm run build:code` is sufficient. Leave the examples
uninstalled.

In the [TypeScript example](examples/typescript-project/src/main.ts#L7),
`split(items, 2)` calls a function imported under a different name. The analyzer
follows the local alias and [re-export](examples/typescript-project/src/utils.ts)
to `lodash.chunk`. On the next line, the property depends on a runtime key.
Here are the two corresponding lines from the inventory.

```text
STATIC_CALL_OBSERVED  lodash  chunk  src/main.ts:7:18  call · typescript-checker · HIGH
UNKNOWN               lodash  UNKNOWN  src/main.ts:8:20  dynamic · typescript-checker · UNKNOWN
```

Try a [Vue component](examples/vue-project/src/Preview.vue) or the
[monorepo example](examples/README.md) next.

```sh
pnpm reachscope advisories examples/vue-project --offline --format html --output review.html
pnpm reachscope inventory examples/monorepo-project --offline
```

Open `review.html` for a script-free report. Use a new output name for each run.

## Review a change

[The migration example](examples/api-change) changes the parameter and return
type of `draw` and removes `reset`. Follow the re-export and nested binding
to [the JSX call](examples/api-change/View.tsx#L6). Review the handler separately.

```sh
pnpm reachscope impact bridge.ts examples/api-change --symbol render
pnpm reachscope breaking-changes --before examples/api-change/before.d.ts --after examples/api-change/after.d.ts
pnpm reachscope migration examples/api-change --package @demo/canvas --before examples/api-change/before.d.ts --after examples/api-change/after.d.ts --format json
```

### Review one package entry point

A root usage query includes subpaths. To narrow a migration, pass the exact
entry described by the declarations. In [this example](examples/entrypoint-upgrade)
`palette/browser` is an npm alias for `@demo/colors/browser`. The client loads it
asynchronously. The server uses a different entry with the same export name.

```sh
pnpm reachscope usage @demo/colors/browser examples/entrypoint-upgrade --symbol mix --offline
pnpm reachscope migration examples/entrypoint-upgrade --package @demo/colors/browser --before examples/entrypoint-upgrade/before.d.ts --after examples/entrypoint-upgrade/after.d.ts --format json --offline
```

Both the argument and return type changed at [one client call](examples/entrypoint-upgrade/client.ts#L4).
Add `--fail-on-review` to `migration` for a CI job that should return 3 after writing
a report with review tasks. The default exit status stays unchanged.

The [semantic guide](apps/docs/reference/semantic.md) covers the API, five
evidence categories, the incremental session and limits. JSX and Vue preserve
source positions. Nuxt conventions and simple Svelte expressions have partial
support. A changed declaration is a review candidate. Compatibility still
depends on project types and context.

### Trace a type change behind a signature

[This example](examples/indirect-change) keeps `run(input: Input): void` unchanged.
Its nested `Options.enabled` field changes from a string to a boolean.

```sh
pnpm reachscope migration examples/indirect-change --package @demo/jobs --before examples/indirect-change/before.d.ts --after examples/indirect-change/after.d.ts --offline
```

Look for `PARAMETERS_CHANGED`, follow `Input → Options` to the declaration,
then inspect the [aliased call](examples/indirect-change/app.ts#L3).
Use `--format json` to read the original declaration positions in `typeEvidence`.

## Explore the evidence

![ReachScope dashboard for the bundled Vue example, with seven static calls and two advisory matches whose function metadata is unknown](documentation/assets/explorer.png)

Open `apps/explorer/dist/index.html` directly after the full build. Choose
**Open JSON** to load an inventory, an advisory report, a database export or a
benchmark. The explorer keeps imported data in memory and works without a
server, account or telemetry. The screenshot uses the bundled examples and
[attributed sample data](data/README.md).

Already have the offline kit? Extract `reachscope-0.1.0-offline.tar.gz`,
open `explorer.html` or run `node reachscope.mjs doctor --offline` from the
extracted directory. The kit includes all runtime packages and needs Node.js
26 for the CLI. See the [offline instructions](documentation/release/OFFLINE.md).

## Inspect your project

Run ReachScope from its own checkout. Pass the root of the project under review,
or the monorepo root when an app imports sibling packages. For JSON pipelines,
use the built Node entry point directly.

```sh
node apps/cli/dist/bin.js inventory "/path/to/project" --offline --format json
node apps/cli/dist/bin.js advisories "/path/to/project" --offline --format json --output project.json
```

Scans leave the target untouched. An explicit `--output` creates a new file.
Choose a path outside the target tree. Reports can reveal private project details.
For CI, `--fail-on-diagnostics` returns 2 when a scan produces diagnostics.
It takes precedence over `migration --fail-on-review`.
A matching advisory never changes the exit code by itself.

| Observation            | What it means                                                  |
| ---------------------- | -------------------------------------------------------------- |
| `DEPENDENCY_DECLARED`  | A manifest names a dependency and possibly a version range.    |
| `IMPORTED`             | Source imports, re-exports or loads a module or binding.       |
| `REFERENCED`           | Code refers to a value, type or component. Check the kind.     |
| `STATIC_CALL_OBSERVED` | A call or constructor resolves to a library binding.           |
| `NOT_OBSERVED`         | No matching value evidence was found within the scan boundary. |
| `UNKNOWN`              | Information is absent or a binding is ambiguous.               |

Each entry includes the file, one-based line and UTF-16 column, analysis method,
confidence, reason and limitations. Dynamic dispatch, generated code and
configuration variants can hide uses. Read the [evidence guide](apps/docs/guide/evidence.md)
and [analysis limits](apps/docs/reference/analysis.md) before interpreting results.

## Supply advisory data

The bundled snapshot covers **four public advisory IDs, eleven npm packages and
thirteen advisory-package pairs**. None supplies a supported function list.
The sample demonstrates the review workflow. It cannot provide comprehensive
advisory coverage.

```sh
pnpm reachscope db build data/advisories/v1.json --database sample.sqlite --offline
pnpm reachscope db validate --database sample.sqlite
pnpm reachscope db stats --database sample.sqlite
pnpm reachscope advisories examples/typescript-project --database sample.sqlite --offline
pnpm reachscope db export --database sample.sqlite --output history.json
```

Use `pnpm reachscope db update file.json --database sample.sqlite --offline`
to import local OSV JSON. Both `db update --osv ID` and `db build --osv ID`
can request one public record from OSV. Only the ID is sent. Offline mode
blocks both requests. Scans never contact OSV.
`pnpm reachscope init` creates an offline JSON configuration.

The importer preserves affected blocks, field provenance and source licenses.
Unknown function names stay unknown. The report retains matching advisories,
unassigned records and conflicts even when a declared range appears disjoint.
See [data and revisions](apps/docs/reference/data.md) and [reuse terms](data/README.md).

## Reproduce the research

```sh
pnpm reachscope benchmark --framework
pnpm reachscope benchmark --validation
pnpm reachscope benchmark --incremental
pnpm research:v3:verify
pnpm research:v3:stress
```

The [current study](research/experiments/05-gegenpruefung.md) checks the active
analyzer against the previous inputs and additional controls. It identified
all 16 positive calls and six indeterminate cases in the known stress set.
On the harder transfer set it confirmed **5 of 8 positive calls**. Three
callback origins remain probable and count as misses. Both versions matched
38 calls and 28 non-call controls in a further sample from ten packages.
These are selected source positions, with no whole-project accuracy claim.

The extended local run compared full and incremental reports over 37,493 edit
steps. Repeated inputs are intentional. Agreement only tests equivalence of
the two procedures. Use `pnpm research:v3:profile` for fresh timing samples
and `pnpm research:v3:memory` to measure individual processes separately.
The [results directory](research/results/v3) separates timings from deterministic
decisions. [Revision 3.1](research/results/v3.1) preserves those predictions
and checks the compatible public API. Experiment versions are independent of
JSON report versions.

### Historical v2 benchmark

```sh
pnpm research:v2:verify
```

The [archived second study](research/experiments/04-semantik.md) compares five methods.
Its 1,152 generated inputs combine 24 expression families, eight origins and
six contexts. The revised method matched 53 of 53 known positions. In 16
later handwritten cases it confirmed **3 of 8 positive calls**, with two
additional probable candidates. All four indeterminate cases were recognized.
The repeated templates and inspected development data limit generalization.
The local [source controls](research/results/v2/revised/independent.json)
cover selected sites in four independently authored projects.

### Historical v1 benchmark

```sh
pnpm reachscope benchmark
pnpm reachscope benchmark --challenge --baseline
pnpm research:verify
pnpm research:run
```

The historical benchmark compares text search, syntax matching and TypeChecker-based
analysis on 158 synthetic cases and 32 separate stress cases. The first
semantic stress trial identified 7 of 16 positive cases. After development,
it identified 15, with 3 of 6 uncertain targets correctly classified.
The later trial used known inputs. Accuracy on independent projects remains open.

A separate check located 50 of 53 annotated calls across 24 additional projects.
Two projects had the right set of exports while missing another use of one
export. Seven fixed runtime controls demonstrate why static and runtime
observations can differ. Only those trusted controls run during the experiments.

The v1 and v2 research scripts replay the verified [reference implementation](research/benchmarks/reference)
in an isolated temporary directory using the installed workspace tools. No Git
history is needed. The CLI benchmark commands always run the active implementation.
`pnpm research:verify` compares six deterministic outputs with the archive.
`pnpm research:run` writes fresh results and resource samples to `artifacts/research/v1`.
See the [English study summary](apps/docs/research.md) and the German
[protocol](research/METHODOLOGY.md), [results](research/RESULTS.md),
[experiment log](research/EXPERIMENT_LOG.md) and [limitations](research/LIMITATIONS.md).

When citing the software, use [CITATION.cff](CITATION.cff) and include the
commit SHA and corpus version for your run. Cite upstream data separately.

## Documentation and development

Start with the [first scan guide](apps/docs/guide/start.md) or run `pnpm docs:dev`
for the English VitePress site on loopback.

| Area           | Resources                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Use ReachScope | [Commands and settings](apps/docs/reference/cli.md) · [Explorer](apps/docs/guide/explorer.md) · [Support](SUPPORT.md)                   |
| Integrate      | [Architecture](documentation/architecture/overview.md) · [Package APIs](apps/docs/reference/packages.md) · [JSON Schemas](data/schemas) |
| Contribute     | [Contribution guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security issue](SECURITY.md)                  |
| Track changes  | [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Build and verification](documentation/release/README.md)                           |

Run `pnpm check` and `pnpm build` before contributing. `pnpm release:verify`
checks all nine tarballs, tests an isolated consumer and verifies a Node-only
offline archive under `artifacts/release/0.1.0`. No files are published.
Add `--compare-reports` to compare 90 terminal, JSON and HTML results
between the workspace CLI and the freshly extracted offline kit.
On a new build machine, use `pnpm release:verify --prepare-metadata` once
to let pnpm fetch any missing registry metadata for the test installation.

## License

Program code, schemas and original synthetic fixtures use [Apache-2.0](LICENSE).
Selected advisory data comes from GitHub Advisory Database contributors via
OSV.dev and retains [separate attribution and CC BY 4.0 terms](data/README.md).
The portable explorer embeds third-party notices for its runtime, fonts and icons.
