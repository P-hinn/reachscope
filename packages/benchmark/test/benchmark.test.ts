import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadCases, measure, methods, runBenchmark, summarize } from '../dist/index.js';

it.each([
  ['main', true, 'baseline'],
  ['main', false, 'predictions'],
  ['challenge', true, 'challenge-initial'],
  ['challenge', false, 'challenge'],
] as const)(
  'compares the active %s predictors (baseline %s) to the original %s file',
  (suite, baseline, name) => {
    const report = runBenchmark(loadCases(suite), undefined, baseline, suite);
    const archived = readFileSync(
      new URL('../../../research/results/v1/' + name + '.json', import.meta.url),
      'utf8',
    );
    expect(report).toEqual(JSON.parse(archived));
  },
);
it.each(methods)('measures %s without changing or scoring different predictions', (method) => {
  const input = loadCases('challenge').slice(0, 8);
  const report = runBenchmark(input, undefined, false, 'challenge');
  const profile = measure(method, input);
  expect(profile.predictions).toEqual(report.cases.map((item) => item.outcomes[method].actual));
  expect(profile.elapsedMs).toBeGreaterThanOrEqual(0);
  expect(profile.sampledPeakHeapBytes).toBeGreaterThan(0);
  expect(profile.sampledPeakRssBytes).toBeGreaterThan(0);
  expect(profile.heapIncreaseBytes).toBeGreaterThanOrEqual(0);
  expect(profile.rssIncreaseBytes).toBeGreaterThanOrEqual(0);
});

it('separates abstention from a true negative and includes missed positives in recall', () => {
  const metrics = summarize([
    { expected: 'CALL', actual: 'CALL' },
    { expected: 'CALL', actual: 'UNKNOWN' },
    { expected: 'NO_CALL', actual: 'UNKNOWN' },
    { expected: 'NO_CALL', actual: 'CALL' },
    { expected: 'NO_CALL', actual: 'NO_CALL' },
    { expected: 'UNKNOWN', actual: 'UNKNOWN' },
    { expected: 'UNKNOWN', actual: 'CALL' },
  ]);
  expect(metrics).toMatchObject({
    tp: 1,
    fp: 1,
    tn: 1,
    fn: 1,
    precision: 0.5,
    recall: 0.5,
    f1: 0.5,
    unknown: 3,
    negativeAbstentions: 1,
    positiveAbstentions: 1,
    unresolvable: 2,
    unknownRecognition: 0.5,
  });
  expect(summarize([]).precision).toBeNull();
});
it('keeps the oracle separate from predictions and preserves stable results', () => {
  const cases = loadCases();
  expect(cases.length).toBeGreaterThanOrEqual(100);
  const report = runBenchmark(cases);
  expect(runBenchmark(cases)).toEqual(report);
  const invalid = runBenchmark(cases.map((item) => ({ ...item, expected: 'UNKNOWN' as const })));
  for (const method of methods) {
    const actual = (data: typeof report) => data.cases.map((item) => item.outcomes[method].actual);
    expect(actual(invalid)).toEqual(actual(report));
    const stats = report.metrics[method];
    expect(
      stats.tp + stats.tn + stats.fp + stats.fn + stats.negativeAbstentions + stats.unresolvable,
    ).toBe(cases.length);
  }
});
