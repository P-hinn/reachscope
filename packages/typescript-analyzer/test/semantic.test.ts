import { it, expect } from 'vitest';
import { semantic } from '../src/v2/index.js';
const scan = (code: string) =>
  semantic({ 'a.ts': "import * as p from 'paint';import {draw} from 'paint';" + code }).sites;
for (const code of [
  'const {a:{b}}={a:{b:draw}};b()',
  "const a='dr';p[a+'aw']()",
  "const {a:{b}}=require('paint');b()",
  'const a={draw};const x={...a,draw};x.draw()',
  'const x={...{draw}};x.draw()',
])
  it(code, () =>
    expect(scan(code)).toContainEqual(
      expect.objectContaining({
        state: 'STATIC_CALL_OBSERVED',
        symbol: code.includes('require') ? 'a.b' : 'draw',
      }),
    ),
  );
for (const code of [
  'const o={draw};send(o);o.draw()',
  'const o={draw};o.draw=other;o.draw()',
  'Reflect.get(p,key)()',
  'resolvePlugin().draw()',
  'const o={draw,...other};o.draw()',
])
  it(code, () => {
    const sites = scan(code);
    expect(sites.some((x) => x.quality === 'UNKNOWN')).toBe(true);
    expect(sites.some((x) => x.state === 'STATIC_CALL_OBSERVED' && x.packageName === 'paint')).toBe(
      false,
    );
  });
it('tracks callback parameters without claiming execution', () =>
  expect(scan('function use<T>(fn:()=>T){fn()} use(draw)')).toContainEqual(
    expect.objectContaining({ symbol: 'draw', quality: 'PROBABLE' }),
  ));
it('follows a local exported table', () =>
  expect(
    semantic({
      'api.ts': "import {draw} from 'paint'; export const api={draw}",
      'view.ts': "import {api} from './api';api.draw()",
    }).sites,
  ).toContainEqual(expect.objectContaining({ symbol: 'draw', state: 'STATIC_CALL_OBSERVED' })));
it('preserves alternative assignments', () =>
  expect(scan('let f;if(flag)f=draw;else f=String;f()')).toContainEqual(
    expect.objectContaining({ quality: 'UNKNOWN' }),
  ));
it('keeps unresolved nested computed calls visible', () =>
  expect(scan('const t={x:{draw}};t.x[key]()')).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN' }),
  ));
it('tracks an unmodified CommonJS var but rejects reassignment', () => {
  const source = "var load=require('lib');";
  expect(scan(source + 'load()')).toContainEqual(
    expect.objectContaining({ packageName: 'lib', state: 'STATIC_CALL_OBSERVED' }),
  );
  expect(
    scan(source + 'load=other;load()').some(
      (x) => x.packageName === 'lib' && x.state === 'STATIC_CALL_OBSERVED',
    ),
  ).toBe(false);
});
it('does not turn competing injected callbacks into a confirmed call', () =>
  expect(scan('function use(fn){fn()} use(draw); use(String)')).toContainEqual(
    expect.objectContaining({ quality: 'POSSIBLE' }),
  ));
it('keeps awaited and pending dynamic imports distinct', () => {
  expect(scan("async function f(){const api=await import('lib');api.paint()}")).toContainEqual(
    expect.objectContaining({ symbol: 'paint', state: 'STATIC_CALL_OBSERVED' }),
  );
  expect(
    scan("const api=import('lib');api.paint()").some((s) => s.state === 'STATIC_CALL_OBSERVED'),
  ).toBe(false);
});
it('recognizes JS checker aliases for require declarations', () => {
  expect(
    semantic({ 'usage.js': "var render=require('lib'); function page(){return render()}" }).sites,
  ).toContainEqual(expect.objectContaining({ state: 'STATIC_CALL_OBSERVED', packageName: 'lib' }));
});
it('does not recover an overwritten value through a nested spread', () => {
  expect(
    scan('const m={draw,...{draw:String}};m.draw()').some(
      (s) => s.state === 'STATIC_CALL_OBSERVED',
    ),
  ).toBe(false);
});
it('does not resolve a type-only alias of a local object', () => {
  const r = semantic({
    'a.ts': "import {draw} from 'paint'; export const table={draw}",
    'b.ts': "import type {table} from './a';table.draw()",
  });
  expect(r.sites.some((s) => s.state === 'STATIC_CALL_OBSERVED')).toBe(false);
});

it('projects each document once and shares positions between passes', () => {
  let projections = 0;
  const report = semantic(
    { 'Box.vue': "import {draw} from 'ink';draw()" },
    {
      projectVue: (_name, text) => {
        projections++;
        return { text, diagnostics: [], map: (offset) => ({ offset, method: 'vue-script' }) };
      },
    },
  );
  expect(projections).toBe(1);
  expect(report.sites).toContainEqual(
    expect.objectContaining({ symbol: 'draw', state: 'STATIC_CALL_OBSERVED', column: 26 }),
  );
});

it.each([
  "export type {table} from './api'",
  "export {type table} from './api'",
  "export type * from './api'",
  "import {table} from './api'; export type {table}",
  "import type {table} from './api'; export {table}",
  "export type {table as renamed} from './api'",
])('keeps local object paths erased across a type-only barrel: %s', (barrel) => {
  const name = barrel.includes('renamed') ? 'renamed' : 'table';
  const report = semantic({
    'api.ts': "import {draw} from 'ink'; export const table={draw}",
    'erased.ts': barrel,
    'barrel.ts': "export * from './erased'",
    'use.ts': 'import {' + name + " as tools} from './barrel'; tools.draw()",
  });
  expect(report.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toEqual([]);
});

it.each([
  "export {table} from './api'",
  "export * from './api'",
  "export type * from './unused';export * from './api'",
  "export type * from './api';export * from './api'",
  "import {table as abc} from './api';export {abc as table}",
])('follows a local table across value edges: %s', (barrel) => {
  const report = semantic({
    'api.ts': "import {draw} from 'ink'; export const table={draw}",
    'unused.ts': 'export type Mode=string',
    'barrel.ts': barrel,
    'use.ts': "import {table as tools} from './barrel'; tools.draw()",
  });
  expect(report.sites).toContainEqual(
    expect.objectContaining({ file: 'use.ts', state: 'STATIC_CALL_OBSERVED', symbol: 'draw' }),
  );
});

it('does not inject a callback into an implementation via a type-only import', () => {
  const report = semantic({
    'api.ts': 'export function run(cb:()=>void){cb()}',
    'app.ts': "import type {run} from './api';import {draw} from 'ink';run(draw)",
  });
  expect(report.sites.filter((s) => s.file === 'api.ts' && s.packageName === 'ink')).toEqual([]);
});
