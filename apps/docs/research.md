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
