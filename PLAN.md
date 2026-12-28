# ReachScope development plan

The first release is a local, read-only inventory tool and a controlled experiment.
An observation is evidence about source text. It never certifies execution, exploitability
or safety. No phase requires a remote service, publication or running a scanned project.

## Delivery sequence

| Phase                      | Deliverable                                                                                                                                                                                                                         | Acceptance evidence                                                                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundation              | Verify Node LTS, compiler and tooling compatibility. Set up strict ESM workspaces, Turbo tasks, test infrastructure, schemas, contributor conventions, architecture and a pre-measurement research protocol.                        | A clean build, schema parity check and contract tests run from the root.                                                                                                           |
| 2. Data infrastructure     | Normalize structured OSV npm records with field provenance, explicit unknowns and separate licensing. Build a deterministic SQLite snapshot with migrations, conflict retention, history, validation, statistics and JSON exchange. | Offline import, repeated import, reversed order, export/rebuild, stale revisions, conflicts, malformed records and rollback are tested.                                            |
| 3. TypeScript and CLI      | Discover project configurations and manifests. Resolve symbols and module paths through the TypeScript compiler. Implement a read-only inventory and local advisory join, CLI configuration and diagnostics.                        | Tests cover import variants, re-exports, shadowing, aliases, calls, references, unresolved constructs and multiple projects. CLI subprocess tests verify output and failure codes. |
| 4. Vue                     | Add SFC parsing, script bindings, scoped template expressions, event handlers, components and source offsets.                                                                                                                       | Tests compare locations against original SFC text and preserve uncertainty for unbound or dynamic expressions.                                                                     |
| 5. Experimental evaluation | Freeze at least 100 labeled synthetic cases and independent text, syntax and semantic methods. Run and archive evaluation, controls, resource observations and limitations.                                                         | Repeat runs compare stable predictions and input digests. Record actual measured values separately from deterministic results. Publish no estimated time entries.                  |
| 6. Developer experience    | Complete accessible offline HTML reporting, local Vue explorer, VitePress site and CI matrix.                                                                                                                                       | Production builds, escaping tests, local data import, UI behavior and navigation checks, with no external runtime dependencies.                                                    |
| 7. Release preparation     | Finalize examples, public interfaces, install instructions, contribution and disclosure guides, changelog, license boundaries, packaged CLI and release procedure.                                                                  | Verify tarballs in an isolated offline consumer, run all checks from a clean build and review tracked artifacts. Do not publish, push, tag or deploy.                              |

## Phase gates

After each phase run all tests, type checking and linting, fix failures and repeat.
Update the development log, research notes where relevant, roadmap and changelog.
Keep tool versions and input fingerprints with measured results. Record any unsupported
platform checks honestly. A configured CI job is not evidence that it passed.

## Design constraints

- Keep original advisory data and analytical observations separate. Retain all matching
  advisories regardless of metadata completeness or observed calls. Distinguish declared
  ranges from installed versions. Never infer functions from a patch or prose.
- Analyze only static files. Do not evaluate application code, load project plugins,
  install target dependencies, write into the target by default or transmit its contents.
- Place contracts in shared, persistence in database, conversion in advisory-importer,
  analyzers behind typed interfaces and orchestration in core. Keep rendering and
  benchmarking outside the analyzer. Prefer standard Node facilities when sufficient.
- Use English for source and public materials, German for internal research records.
  Separate scientific work from engineering, UI and administration. Keep hypothesis
  thresholds distinct from observed results and report negative findings.

## Semantic analysis v2 · 2026-12-27

1. Preserve the v1 source tree and six archived comparisons. Add opt-in subpath
   exports for a second analysis using the same read-only compiler host.
2. R1/R3: write regression controls first. Trace literal paths, escapes and callback
   arguments. Attach categorical reasons to original offsets, keeping uncertainty visible.
3. R4: compare local declaration surfaces and map public changes and internal imports
   to consumers. Test removal, overloads, aliases and type-only changes.
4. R2/R5: project component bindings into the same representation. Reuse unchanged
   isolated inputs and compare incremental reports to clean runs after edits.
5. R6: freeze distinct synthetic partitions, rerun the original challenge and position
   oracle, and check independently authored open-source files. Record failures.
6. Verify all CLI formats, packages, docs, explorer and historical digests locally.

## Differential review

1. Replay the historical suites from their original sources and run the
   current implementation against the same expectations.
2. Keep failing examples before fixing binding, projection, declaration,
   session, advisory and CLI regressions. Match complete reports after edits.
3. Compare selected open-source locations, separate the initial predictions
   from the subsequent corrections and record an additional disjoint sample.
4. Measure equivalent workloads in alternating processes. Check output
   digests before interpreting timings. Separate resource observations.
5. Exercise the entry-point upgrade example, all output formats, failure
   statuses, rebuilt packages, offline browser and isolated installation.
