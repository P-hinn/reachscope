import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compareApi, review } from '../src/v2/evolution.js';
import { semantic } from '../src/v2/index.js';

const samples: { id: string; group: string; before: string; after: string; expected: string[] }[] =
  JSON.parse(
    readFileSync(
      new URL('../../../research/benchmarks/v3/local-types.json', import.meta.url),
      'utf8',
    ),
  );

it.each(samples)(
  'compares $id ($group) with its named change oracle',
  ({ before, after, expected }) => {
    expect(
      compareApi(before, after, { valueExports: true })
        .map((row) => row.symbol + ':' + row.code)
        .sort(),
    ).toEqual(expected);
  },
);

it('links a transitive type change to the original call and both declaration positions', () => {
  const declaration =
    'interface Options {enabled: string}\ntype Input = {opts: Options};\ndeclare function run(x:Input): void; export {run};';
  const after = '\n\n' + declaration.replace('string', 'number');
  const analysis = semantic({ 'app.ts': "import {run as execute} from 'lib';\nexecute(opts);" });
  const [task] = review('lib', compareApi(declaration, after), analysis);
  expect(task).toMatchObject({
    symbol: 'run',
    code: 'PARAMETERS_CHANGED',
    quality: 'CONFIRMED_STATIC',
    typeEvidence: [
      {
        reference: 'Input',
        changed: 'Options',
        before: { line: 1, column: 11 },
        after: { line: 3, column: 11 },
      },
    ],
  });
  expect(task?.sites).toContainEqual(
    expect.objectContaining({ file: 'app.ts', line: 2, column: 1, state: 'STATIC_CALL_OBSERVED' }),
  );
});

it('keeps independent parameter and return witnesses apart across an overload set', () => {
  const a =
    'type Left=1; type Right=2; declare function run(x:Left):Right; declare function run(x:false):Right; export {run};';
  const changes = compareApi(a, a.replace('1', '3').replace('2', '4'));
  expect(changes).toMatchObject([
    { code: 'PARAMETERS_CHANGED', typeEvidence: [{ changed: 'Left' }] },
    { code: 'RETURN_CHANGED', typeEvidence: [{ changed: 'Right' }] },
  ]);
});

it('does not report an unchanged recursive surface when a disconnected cycle changes', () => {
  const a =
    'type A={b:B, x:string};type B={a:A};type Other={next:Other,value:boolean};declare function run(x:A):B;export {run};';
  expect(compareApi(a, a.replace('boolean', 'string'))).toEqual([]);
});

it('distinguishes renamed callback bindings from a changed type predicate', () => {
  const a = 'export function wrap(fn:(x:unknown,y:unknown)=>x is string):void;';
  const b = 'export function wrap(fn:(a:unknown,b:unknown)=>a is string):void;';
  expect(compareApi(a, b)).toEqual([]);
  expect(compareApi(a, b.replace('a is', 'b is'))).toMatchObject([{ code: 'PARAMETERS_CHANGED' }]);
});

const erasure = compareApi(
  'declare class Box {x:number} export {Box};',
  'declare class Box {x:number} export type {Box};',
  { valueExports: true },
);
it.each([
  "import type {Box} from 'lib'; let b:Box;",
  "import {type Box as View} from 'lib';let b:View;",
  "export type {Box as View} from 'lib';",
])(
  'retains explicit erased evidence as information when only the value disappears in %s',
  (source) => {
    const [entry] = review('lib', erasure, semantic({ 'a.ts': source }));
    expect(entry).toMatchObject({
      code: 'VALUE_EXPORT_REMOVED',
      action: 'INFORMATION',
      basis: 'TYPE_ONLY_EVIDENCE',
    });
    expect(entry?.sites.length).toBeGreaterThan(0);
  },
);
it.each([
  "import {Box} from 'lib';new Box();",
  "export {Box} from 'lib';",
  "import {Box} from 'lib'; let b:Box;",
  "import type {Box} from 'lib'; import {Box as B} from 'lib'; new B();",
  "import type {Box} from 'lib';const p = import(unknown);",
  "import type {Box} from 'lib'; const = 1;",
])('keeps a value review for possible value usage or incomplete coverage in %s', (source) => {
  expect(review('lib', erasure, semantic({ 'a.ts': source }))[0]?.action).toBe('REPLACE_OR_REMOVE');
});
it('keeps a shape change or removed export actionable for type-only consumers', () => {
  const analysis = semantic({ 'a.ts': "import type {Box} from 'lib';let b:Box;" });
  for (const next of ['export interface Box {x:string}', 'export {};']) {
    const changes = compareApi('export interface Box {x:number}', next);
    expect(review('lib', changes, analysis)[0]?.action).not.toBe('INFORMATION');
  }
});
