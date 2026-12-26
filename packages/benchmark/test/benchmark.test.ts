import { expect, it } from 'vitest';
import { loadCases, methods, runBenchmark, summarize } from '../dist/index.js';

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
