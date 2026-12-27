import { expect, it } from 'vitest';
import { compareApi, impact, review } from '../src/v2/evolution.js';
import { semantic } from '../src/v2/index.js';
const before =
  'export function f<T>(x:T):T;export function f(x:string):string;export const gone:number;';
const after = 'export function f<T>(x:T,y?:string):boolean;';
it('matches overload, parameter, return and removal changes to original symbols', () => {
  const changes = compareApi(before, after);
  expect(changes.map((x) => x.code)).toEqual(
    expect.arrayContaining([
      'REMOVED_EXPORT',
      'PARAMETERS_CHANGED',
      'RETURN_CHANGED',
      'OVERLOADS_CHANGED',
    ]),
  );
  const result = review('lib', changes, semantic({ 'a.ts': "import {f as g} from 'lib';g(42)" }));
  expect(
    result.find((r) => r.symbol === 'f')?.sites.some((s) => s.state === 'STATIC_CALL_OBSERVED'),
  ).toBe(true);
  expect(result.find((r) => r.symbol === 'gone')?.quality).toBe('NOT_OBSERVED');
});
it('ignores parameter spelling and comments', () =>
  expect(
    compareApi('export function f(x:number):void;', '/*a*/ export function f( n: number ): void;'),
  ).toEqual([]));
it('rejects invalid input', () => expect(() => compareApi(before, 'export function f(')).toThrow());
it('retains the re-export path and omits unrelated direct imports', () => {
  const result = impact(
    {
      'a.ts': 'export const x=1,y=2',
      'b.ts': "export {x as z} from './a'",
      'c.ts': "import {z} from './b';console.log(z)",
      'd.ts': "import {y} from './a'",
    },
    'a.ts',
    'x',
  );
  expect(result.map((r) => r.file)).toEqual(['b.ts', 'c.ts']);
});
it('retains additions and distinguishes constraints and callable variables', () => {
  const a = 'export const read:<T extends string>(x:T)=>T;';
  const b = 'export const read:<T extends number>(x:T)=>T; export type Result=string;';
  expect(compareApi(a, b).map((c) => c.code)).toEqual(['ADDED_EXPORT', 'GENERICS_CHANGED']);
});
it('rejects a partial barrel rather than inventing removals', () =>
  expect(() => compareApi(before, "export * from './unknown';")).toThrow());
