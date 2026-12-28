# Experimental evaluation

The main corpus asks 158 questions about harmless synthetic TypeScript, JavaScript
and Vue inputs. A separate set asks 32 harder questions. Each predictor receives
only source files and a target package and symbol. An oracle labels direct call
sites. Agreement with the oracle is independent of runtime execution.

- **Text search** looks for a call-shaped spelling.
- **Syntax tree** matches each file against a local import table.
- **TypeChecker** traces bindings through the production inventory.

## Main observations

On the initial main trial, the semantic method found 94 of 96 positive cases,
with zero false positives and one abstention on a negative. On the first stress
trial it found 7 of 16 positives. After development the corresponding counts
were 96 and 15. The final stress trial identified only 3 of 6 uncertain targets.

These are results on known inputs. Precision and recall cannot establish safety.
Many cases share patterns and a common export. Real-world validation and
independent annotation remain open. No novelty or comparative claim about other
security products follows from this experiment.

## Site-level check

A separate experiment tests the exact package, symbol, file, line and UTF-16
column of 53 annotated calls in 24 additional synthetic projects. The semantic
method located 50 and reported no extra sites. The set of used exports matched
in 23 projects. Only 21 had all positions correct. Checking export presence
alone concealed a missed second call in two programs. See the archived
`research/results/v1/locations.json` for the individual misses.

## Reproduce

```sh
pnpm research:verify
pnpm research:run
pnpm reachscope benchmark --challenge --baseline
pnpm reachscope benchmark --format json --output results.json
```

Verification compares predictions, control results and both initial semantic trials.
The full experiment also records timings and sampled memory in five isolated Node
processes per method. New files go to `artifacts/research/v1`. The archived results
are in `research/results/v1`. The separate runtime control executes seven fixed
synthetic programs. Application code is never evaluated by the inventory.

## Scoring

Precision is TP divided by TP plus FP. Recall is TP divided by TP plus FN.
F1 is twice TP divided by twice TP plus FP plus FN. A zero denominator yields
null. A positive abstention counts as a miss, while a negative abstention is
reported separately. Unknown targets are evaluated separately from the resolvable
subset. The 95% precision and 90% recall goals are provisional.

See the German protocol, experiment log, related work and limitations in the
repository's research directory. The [explorer](/guide/explorer) includes an
offline reader and per-case outcomes.

## Semantic series

The newer study adds a bounded value trace and an incremental procedure.
Its 1,152 generated fixtures reuse 24 expression families. The revised method
matched all 53 known positions. In a separate set of 16 later examples, it
confirmed three of eight positive calls and recognized all four indeterminate
cases. Two probable callbacks count as misses under the strict rule. For
15 hand-selected sites in four further open-source projects the historical
checker and both new methods agreed with the labels. These samples do not
establish whole-project accuracy. See [running the comparison](./reference/semantic).

## Current comparison

The v3 study keeps the original labels and measured results available. The
current semantic analysis confirms 5 of 8 positive calls in the 16 transfer
examples, including a dynamic import callback and a Svelte conditional. Three
callbacks remain probable. The strict score treats them as misses.

A separately marked sample of 42 locations in dependency sources exposed
a problem with stable CommonJS bindings. The revised method matches the
30 calls and 12 non-call references after seeing these examples. On a
second sample from ten other projects, both versions identified all 38
calls and 28 non-calls on first evaluation. The samples target explicit
import patterns. Neither evaluates all calls in a project. Annotation
came from a single reviewer.

The incremental comparison checks every reported site and diagnostic after
each edit. It found 1,123 differences in 3,893 comparisons in the reference
implementation. The current implementation matched a fresh run in all
3,893 comparisons and all 37,493 comparisons in the extended run, which
includes the smaller suite. Agreement does not establish that either
analysis is correct. Some changes invalidate the whole project.

```sh
pnpm research:verify
pnpm research:v2:verify
pnpm research:v3:verify
pnpm research:v3:stress
pnpm research:v3:profile
pnpm research:v3:memory
```

The first two commands use the pinned reference and the workspace lockfile.
The third checks the active implementation against the versioned predictions,
including two sets of 36 declaration pairs and 46 typed consumers. The stress command runs the extended
edit stream. The optional profile compares 14 scenarios using the same inputs
and matching result digests. Wall time and memory depend on the machine.
The memory command compares process peaks and retained heap in six pairs of
fresh processes per scenario. Inspect `profiles.json` and `memory.json` under
`artifacts/research/results/v3.1` for individual samples.

Revision 3.1 keeps the two-argument API compatible with exhaustive code
handling. The declaration and consumer trials explicitly select detailed
value export rows. The new method fingerprints are recorded separately.
All 16 deterministic files preserve their earlier payloads. The verifier
checks the hashes of both revisions and the freshly computed results.

### Migration tasks and compiler diagnostics

The 46 synthetic consumers compile against their first declaration.
TypeScript 6.0.3 reports a new error in 25 consumers after the switch.
The reference produces tasks in 18 of those 25 cases and the revised
implementation in 25. The latter also flags 14 of the 21 consumers that
still compile. For example, changing a return type may leave a caller
that ignores the result unaffected. These are counts of programs with at
least one task. The study compares review coverage with the diagnostics of
a particular compiler configuration. It does not measure runtime breakage.
See `research/results/v3/consumers.json` for individual diagnostic codes
and decisions.
