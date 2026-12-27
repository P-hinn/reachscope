# ADR 7 · Versioned semantic analysis

Keep the original inventory, consumer contracts, benchmarks and scanner inputs
stable. The new ESM subpaths live under src/v2 and have their own digest and
Zod contract. No v1 source file covered by the position study changes. No
database migration is needed. The v2 report has no persistent database state.

The compiler pass layers a bounded value trace over the original observations.
A second compiler program has a cost but preserves comparability with C.
Reuse the static host for declarations and consumer graph queries. Do not load
ambient dependencies, run project plugins or infer assignment compatibility
from textual differences. Graph reachability concerns modules. Evidence
about execution is a different question.

Use explicit framework projections. Keep typed and erased imports separate.
Candidate arguments and module dependencies carry categorical reasons. Cache
only complete connected input groups in memory. Fall back to whole groups
when module resolution settings might link apparently unrelated sources.

ReachScope has no dependency on Cradle. Package compliance, SBOM production,
artifact inspection and release policy stay outside this scope. The existing
local advisory database remains optional. Keep the existing explorer on its
validated v1 inputs. Use independent HTML output for the new commands.
