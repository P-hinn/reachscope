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

it('separates entry points and follows npm aliases to the canonical package', () => {
  const remove = compareApi('export function draw():void;', 'export {};');
  const analysis = semantic({
    'package.json': '{"dependencies":{"compat":"npm:@acme/ink@^1.0.0"}}',
    'root.ts': "import {draw as f} from 'compat';f()",
    'theme.ts': "import {draw} from 'compat/theme';draw()",
    'ui.ts': "import {draw} from '@acme/ink/ui';draw()",
    'other.ts': "import {draw} from '@other/ink/ui';draw()",
  });
  for (const [entry, file] of [
    ['@acme/ink', 'root.ts'],
    ['@acme/ink/ui', 'ui.ts'],
    ['@acme/ink/theme', 'theme.ts'],
  ] as const) {
    const row = review(entry, remove, analysis)[0];
    expect(row?.quality).toBe('CONFIRMED_STATIC');
    expect(row?.sites.map((s) => s.file)).toEqual([file, file]);
  }
  expect(review('@acme/ink/unknown', remove, analysis)[0]?.quality).toBe('NOT_OBSERVED');
});

it('retains unresolved uses and namespace calls in source order without merging lookalike names', () => {
  const changes = compareApi(
    'export function run():void;export function unused():void;',
    'export {};',
  );
  const r = review(
    'lib',
    changes,
    semantic({ 'a.ts': "import * as p from 'lib';p[key]();p.run.now();p.runner();p();" }),
  );
  const run = r.find((x) => x.symbol === 'run');
  expect(run?.quality).toBe('CONFIRMED_STATIC');
  expect(run?.sites.map((s) => s.symbol)).toEqual(['UNKNOWN', 'run.now', '*']);
  expect(r.find((x) => x.symbol === 'unused')?.quality).toBe('POSSIBLE');
});
it('detects an erased value even if the underlying class did not change', () => {
  const pre = 'declare class Box { draw():void; } ';
  for (const text of ['export type {Box};', 'export {type Box};']) {
    expect(
      compareApi(pre + 'export {Box};', pre + text, { valueExports: true }).map((c) => c.code),
    ).toEqual(['VALUE_EXPORT_REMOVED']);
    expect(
      compareApi(pre + text, pre + 'export {Box};', { valueExports: true }).map((c) => c.code),
    ).toEqual(['VALUE_EXPORT_ADDED']);
  }
});
it('detects changes to the mutability of exported variables including callable ones', () => {
  const source = 'export const a:number;export const f:(x:number)=>string;';
  expect(compareApi(source, source.replaceAll('const', 'let')).map((c) => c.symbol)).toEqual([
    'a',
    'f',
  ]);
});
it('compares callable CommonJS export assignments and locates require calls', () => {
  const changes = compareApi(
    'declare function read(x:number):void; export = read;',
    'declare function read(x:string):void; export = read;',
  );
  expect(changes).toMatchObject([{ symbol: 'export=', code: 'PARAMETERS_CHANGED' }]);
  const rows = review('lib', changes, semantic({ 'view.ts': "const read=require('lib');read(1)" }));
  expect(rows[0]?.sites).toContainEqual(expect.objectContaining({ state: 'STATIC_CALL_OBSERVED' }));
});
it('uses the strongest first hop per consumer regardless of import order', () => {
  const files = {
    'api.ts': 'export const draw=1',
    'z.ts': "import * as ns from './api';\nimport {draw as local} from './api';",
    'side.ts': "import './api';",
  };
  expect(impact(files, 'api.ts', 'draw')).toMatchObject([
    { file: 'z.ts', quality: 'CONFIRMED_STATIC', line: 2 },
  ]);
  expect(
    impact(files, 'api.ts')
      .map((s) => s.file)
      .sort(),
  ).toEqual(['side.ts', 'z.ts']);
});
it('follows TypeScript import assignments, constant loaders and normalized module paths', () => {
  const files = {
    'src/api.ts': 'export const draw=1',
    'one.ts': "import ns = require('./src/api');",
    'two.ts': "const target='./src/api';import(target);",
    'three.ts': "const target='./src/api';require(target);",
  };
  for (const path of ['./src/api.ts', 'src\\api.ts', 'src/alt/../api.ts']) {
    const paths = impact(files, path, 'draw');
    expect(paths.map((s) => s.file).sort()).toEqual(['one.ts', 'three.ts', 'two.ts']);
    expect(paths.every((s) => s.quality === 'POSSIBLE' && s.path[0] === 'src/api.ts')).toBe(true);
  }
});

it('distinguishes an erased this parameter from a positional argument', () => {
  const changes = compareApi(
    'export function f(this:string, count:number):void;',
    'export function f(s:string,count:number):void;',
  );
  expect(changes).toMatchObject([
    {
      symbol: 'f',
      code: 'PARAMETERS_CHANGED',
      before: [{ parameters: [{ receiver: true }, { type: 'number' }] }],
    },
  ]);
});

it('tracks both type shape and loss of the runtime export', () => {
  const previous = 'export class Box { open():void; }';
  const next = 'export interface Box { open():void; }';
  expect(
    compareApi(previous, next, { valueExports: true })
      .map((c) => c.code)
      .sort(),
  ).toEqual(['SHAPE_CHANGED', 'VALUE_EXPORT_REMOVED']);
  expect(
    compareApi(next, previous, { valueExports: true })
      .map((c) => c.code)
      .sort(),
  ).toEqual(['SHAPE_CHANGED', 'VALUE_EXPORT_ADDED']);
});
it('does not count the loss of a merged value as the loss of an overload', () => {
  expect(
    compareApi('export type T=string;export const T:number;', 'export type T=string;', {
      valueExports: true,
    })
      .map((c) => c.code)
      .sort(),
  ).toEqual(['SHAPE_CHANGED', 'VALUE_EXPORT_REMOVED']);
});

it('keeps printed signatures readable and compares type parameter identity', () => {
  const f1 = 'export function pick<T,K extends keyof T>(item:T,key:K):T[K];';
  const f2 = 'export function pick<I,P extends keyof I>(object:I,prop:P):I[P];';
  expect(compareApi(f1, f2)).toEqual([]);
  expect(compareApi(f1, f2.replace('I[P]', 'I'))).toMatchObject([
    { code: 'RETURN_CHANGED', before: [{ returns: 'T[K]' }], after: [{ returns: 'I' }] },
  ]);
});
it('uses the bound parameter, including in predicates, without renaming property keys', () => {
  const original = 'export function f(x:unknown,y:unknown):x is string;';
  expect(compareApi(original, 'export function f(a:unknown,b:unknown):a is string;')).toEqual([]);
  expect(compareApi(original, 'export function f(a:unknown,b:unknown):b is string;')).toMatchObject(
    [{ code: 'RETURN_CHANGED' }],
  );
  expect(
    compareApi('export function f<T>(x:T):{T:T};', 'export function f<X>(x:X):{X:X};'),
  ).toMatchObject([{ code: 'RETURN_CHANGED' }]);
});

it('ignores private variable names, redundant type parentheses and literal quote style', () => {
  const a = "declare const input: ('read'); export {input as selection};";
  const b = 'declare const output: "read"; export {output as selection};';
  expect(compareApi(a, b)).toEqual([]);
  expect(compareApi(a, b.replace('read', 'write'))).toMatchObject([{ code: 'SHAPE_CHANGED' }]);
  expect(
    compareApi('export const f:(x:number)=>string;', 'export const f:((n:string)=>string);'),
  ).toMatchObject([{ code: 'PARAMETERS_CHANGED' }]);
});
it('distinguishes type operators, readonly modifiers, and nested parameter roles', () => {
  const a = 'export function f<T>(v:T):readonly string[];';
  expect(compareApi(a, a.replace('readonly ', ''))).toMatchObject([{ code: 'RETURN_CHANGED' }]);
  expect(
    compareApi('export function f<T>(v:T):T[];', 'export function f<T>(v:T):[T];'),
  ).toMatchObject([{ code: 'RETURN_CHANGED' }]);
  expect(
    compareApi(
      'export function f(a: (string|number)[]):void;',
      'export function f(a:string|number[]):void;',
    ),
  ).toMatchObject([{ code: 'PARAMETERS_CHANGED' }]);
});
