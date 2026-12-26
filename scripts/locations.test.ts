import { expect, it } from 'vitest';
import { compareSites, unmark } from './locations.ts';

it('removes all location markers and counts UTF-16 positions independently', () => {
  const result = unmark('a.ts', "x\r\n🌈«ink:paint»p(«paper:wrap»w('x'));");
  expect(result.plain).toBe("x\r\n🌈p(w('x'));");
  expect(result.expected).toEqual([
    { file: 'a.ts', line: 2, column: 3, packageName: '@reach-lab/ink', symbol: 'paint' },
    { file: 'a.ts', line: 2, column: 5, packageName: '@reach-lab/paper', symbol: 'wrap' },
  ]);
  expect(() => unmark('x', '«other:name»fn()')).toThrow('Unparsed marker');
  expect(() => unmark('x', '«ink:paint»')).toThrow('Empty');
});

it('counts coordinate errors and missing duplicate calls even when the export set matches', () => {
  const a = unmark('x', '«ink:paint»p(); «ink:paint»p();');
  const b = unmark('x', ' «ink:paint»p();');
  const result = compareSites(a.expected, b.expected);
  expect(result.hiddenByPresence).toBe(true);
  expect(result.missing).toHaveLength(2);
  expect(result.extra).toHaveLength(1);
  expect(compareSites([], []).exact).toBe(true);
  expect(compareSites(a.expected, [...a.expected].reverse()).exact).toBe(true);
  expect(() => compareSites([...a.expected, ...a.expected], [])).toThrow('Duplicate');
});
