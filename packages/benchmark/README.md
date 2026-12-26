# @reachscope/benchmark

`loadCases('main' | 'challenge')` reads a bundled immutable fixture collection.
`runBenchmark(cases?, progress?, baseline?, suite?)` returns deterministic predictions,
metrics and the script-only control. The baseline switch reproduces the initial
semantic pass for the selected suite. Pass the corresponding cases when selecting
a suite. `summarize` implements the published abstention accounting. `measure`
samples one method in the current process. The repository experiment driver isolates
measurements in fresh Node processes.

Cases contain only static source strings. Each predictor receives files and a target
without the oracle. The separate runtime experiment is confined to the repository's
fixed, explicitly imported synthetic controls. No benchmark or scan evaluates user
source code. Synthetic results cannot be interpreted as a safety or performance guarantee.
