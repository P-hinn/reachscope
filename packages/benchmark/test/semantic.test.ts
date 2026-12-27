import { it, expect } from 'vitest';
import { evaluate, synthetic, loadCases } from '../dist/index.js';
it('keeps new inputs disjoint by content, identity and expression family', () => {
  const splits = (['development', 'regression', 'validation'] as const).map(synthetic);
  const all = splits.flat();
  expect(new Set(all.map((c) => JSON.stringify(c.files))).size).toBe(1152);
  expect(new Set(all.map((c) => c.id)).size).toBe(1152);
  const names = splits.map((rows) => new Set(rows.map((r) => r.constructs[1])));
  expect(new Set(names.flatMap((g) => [...g])).size).toBe(24);
});
it('compares edited and full reports without using the oracle as input', () => {
  const cases = loadCases('challenge');
  const result = evaluate(cases);
  expect(result.equal).toBe(cases.length);
  expect(result.partial).toBeGreaterThan(0);
  expect(
    evaluate(cases.map((item) => ({ ...item, expected: 'UNKNOWN' }))).rows.map((r) => r.outcomes),
  ).toEqual(result.rows.map((r) => r.outcomes));
});
