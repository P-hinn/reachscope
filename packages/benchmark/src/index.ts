import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { canonicalJson, z } from '@reachscope/shared';
import {
  caseSchema,
  methods,
  type Method,
  type Result,
  type TestCase,
  type Procedure,
  type Query,
} from './contracts.js';
import { procedures, withoutTemplate, originalSemantic, initialChallenge } from './methods.js';
import { outcome, summarize } from './metrics.js';
export * from './contracts.js';
export * from './metrics.js';
export { procedures, withoutTemplate };

export function loadCases(suite: 'main' | 'challenge' = 'main'): TestCase[] {
  const data: unknown = JSON.parse(
    readFileSync(
      new URL(suite === 'main' ? './cases.json' : './challenge.json', import.meta.url),
      'utf8',
    ),
  );
  const items = z
    .array(caseSchema)
    .min(suite === 'main' ? 100 : 1)
    .parse(data);
  const unique = (select: (item: TestCase) => string) =>
    new Set(items.map(select)).size === items.length;
  if (!unique((item) => item.id) || !unique((item) => canonicalJson(item.files)))
    throw new Error('Duplicate benchmark identity or input');
  return items;
}
export function corpusHash(cases: TestCase[]): string {
  return createHash('sha256').update(canonicalJson(cases)).digest('hex');
}
function query({ files, target }: Query): Query {
  return { files, target };
}
function classify(item: TestCase, procedure: Procedure) {
  const prediction = procedure(query(item));
  return outcome(item.expected, prediction);
}
function metrics(rows: Result[], method: Method) {
  return summarize(rows.map((r) => ({ expected: r.expected, actual: r.outcomes[method].actual })));
}
function comparison(rows: Result[]) {
  return {
    text: metrics(rows, 'text'),
    ast: metrics(rows, 'ast'),
    semantic: metrics(rows, 'semantic'),
  };
}

/** Predictors receive the files and target only. Measurements are deliberately separate. */
export function runBenchmark(
  cases = loadCases(),
  progress?: (step: string) => void,
  baseline = false,
  suite: 'main' | 'challenge' = 'main',
) {
  const selected = baseline
    ? suite === 'main'
      ? originalSemantic
      : initialChallenge
    : procedures.semantic;
  const rows: Result[] = cases.map((item, index) => {
    if (index % 40 === 0) progress?.(`Evaluating case ${index + 1} of ${cases.length}`);
    return {
      id: item.id,
      description: item.description,
      expected: item.expected,
      difficulty: item.difficulty,
      constructs: item.constructs,
      target: item.target,
      limitations: item.limitations,
      outcomes: {
        text: classify(item, procedures.text),
        ast: classify(item, procedures.ast),
        semantic: classify(item, selected),
      },
    };
  });
  const subset = (tag: string) => rows.filter((r) => r.constructs.includes(tag));
  const only = cases.filter((item) => item.constructs.includes('template-only'));
  const scriptControl = only.map((item) => ({
    id: item.id,
    expected: item.expected,
    ...classify(item, withoutTemplate),
  }));
  return {
    schemaVersion: 1 as const,
    corpusVersion: suite === 'main' ? 'v1' : 'challenge-v1',
    corpusSha256: corpusHash(cases),
    methods: [...methods],
    metrics: comparison(rows),
    groups: {
      shadowing: comparison(subset('shadowing')),
      templateOnly: comparison(subset('template-only')),
      basic: comparison(rows.filter((r) => r.difficulty === 'basic')),
      intermediate: comparison(rows.filter((r) => r.difficulty === 'intermediate')),
      advanced: comparison(rows.filter((r) => r.difficulty === 'advanced')),
    },
    scriptControl: { metrics: summarize(scriptControl), cases: scriptControl },
    cases: rows,
  };
}
export type BenchmarkReport = ReturnType<typeof runBenchmark>;

export function measure(method: Method, cases = loadCases()) {
  const procedure = procedures[method];
  const inputs = cases.map(query);
  const predictions: string[] = [];
  globalThis.gc?.();
  const initial = process.memoryUsage();
  let heapPeak = initial.heapUsed,
    rssPeak = initial.rss;
  let time = 0;
  for (const input of inputs) {
    const before = performance.now();
    const result = procedure(input);
    time += performance.now() - before;
    predictions.push(result.actual);
    const memory = process.memoryUsage();
    heapPeak = Math.max(heapPeak, memory.heapUsed);
    rssPeak = Math.max(rssPeak, memory.rss);
  }
  return {
    method,
    elapsedMs: time,
    sampledPeakHeapBytes: heapPeak,
    heapIncreaseBytes: heapPeak - initial.heapUsed,
    sampledPeakRssBytes: rssPeak,
    rssIncreaseBytes: rssPeak - initial.rss,
    predictions,
  };
}
export { validation, synthetic, evaluate, predict } from './validation.js';
export { transfer } from './transfer.js';
