import { expect, it } from 'vitest';
import { analyzeUsage, Session, type FileSet } from '../src/v2/index.js';

it.each([
  ['.', 'index.ts'],
  ['./', 'index.ts'],
  ['./kit/', 'kit/index.ts'],
  ['./kit/../', 'index.ts'],
  ['./kit/index.js', 'kit/index.ts'],
  ['./kit/index', 'kit/index.tsx'],
  ['./kit/index.mjs', 'kit/index.mts'],
  ['./kit/index.cjs', 'kit/index.cts'],
])('invalidates directory and extension substitutions for %s → %s', (specifier, file) => {
  const session = new Session();
  const common = {
    'idle.ts': "import {rest} from 'idle';rest()",
    'view.ts': "import {draw} from '" + specifier + "';draw()",
  };
  session.update(common);
  for (const name of ['ink', 'paper']) {
    const files = { ...common, [file]: "export {draw} from '" + name + "'" };
    const full = analyzeUsage(files);
    expect(full.sites).toContainEqual(
      expect.objectContaining({
        file: 'view.ts',
        state: 'STATIC_CALL_OBSERVED',
        packageName: name,
      }),
    );
    const edit = session.update(files);
    expect(edit.report).toEqual(full);
    expect(edit.reused).toEqual(['idle.ts']);
    expect(edit.recomputed).toContain('view.ts');
  }
  expect(session.update(common).report).toEqual(analyzeUsage(common));
});

it('matches full analysis when the preferred target appears or disappears', () => {
  const session = new Session();
  const app = { 'src/index.ts': "import {paint} from '../lib';paint()" };
  const indirect = { ...app, 'lib/index.ts': "export {paint} from 'first'" };
  const direct = { ...indirect, 'lib.ts': "export {paint} from 'second'" };
  const trees: FileSet[] = [app, indirect, direct, indirect, app, direct, {}];
  for (const files of trees) expect(session.update(files).report).toEqual(analyzeUsage(files));
});

it('treats a shared Nuxt config as a dependency of Vue classifications', () => {
  const session = new Session();
  const page = { 'View.vue': "<script setup>import {paint} from 'ink';paint()</script>" };
  for (const files of [page, { ...page, 'nuxt.config.ts': 'export default {}' }, page])
    expect(session.update(files).report).toEqual(analyzeUsage(files));
});

it('compares exact input snapshots even when the caller edits the same object', () => {
  const files = { 'a.ts': "import {paint} from 'red';paint()", 'b.ts': 'export {}' };
  const session = new Session();
  session.update(files);
  files['a.ts'] = files['a.ts'].replace('red', 'tan');
  const next = session.update(files);
  expect(next.reused).toEqual(['b.ts']);
  expect(next.report).toEqual(analyzeUsage(files));
});

it('rejects ambiguous normalized file identities consistently', () => {
  const files = { './a.ts': 'export {}', 'a.ts': "import {draw} from 'ink';draw()" };
  expect(() => analyzeUsage(files)).toThrow(/duplicate|collision/i);
  expect(() => new Session().update(files)).toThrow(/duplicate|collision/i);
});

it.each([
  ['./a.ts', 'a.tsx'],
  ['./a.tsx', 'a.ts'],
  ['./a.mts', 'a.mjs'],
  ['./a.cts', 'a.cjs'],
  ['./a.d.ts', 'a.ts'],
  ['/project/a.js', 'a.ts'],
  ['/project/a/', 'a/index.ts'],
])('delegates %s to the compiler when the selected target is %s', (specifier, key) => {
  const session = new Session();
  const app = {
    'view.ts': "import {render} from '" + specifier + "';render()",
    'idle.ts': 'export {}',
  };
  session.update(app);
  for (const name of ['ink', 'print']) {
    const files = { ...app, [key]: "export {render} from '" + name + "'" };
    const full = analyzeUsage(files);
    expect(full.sites).toContainEqual(
      expect.objectContaining({
        state: 'STATIC_CALL_OBSERVED',
        packageName: name,
        file: 'view.ts',
      }),
    );
    expect(session.update(files).report).toEqual(full);
  }
  expect(session.update(app).report).toEqual(analyzeUsage(app));
});
it.each(['/* defer */', '// lazy\n'])(
  'keeps constant imports with comments connected (%s)',
  (comment) => {
    const session = new Session();
    const view = {
      'a.ts': "export {render} from 'ink'",
      'view.ts': "const k='./a';import " + comment + '(k).then(m=>m.render())',
    };
    expect(session.update(view).report).toEqual(analyzeUsage(view));
    const edited = { ...view, 'a.ts': "export {render} from 'new'" };
    expect(session.update(edited).report).toEqual(analyzeUsage(edited));
  },
);
it('detects an escaped workspace self-reference without relying on raw substrings', () => {
  const files = {
    'package.json': '{"name":"self","main":"a.ts"}',
    'a.ts': "export {render} from 'ink'",
    'view.ts': "import {render} from 'se\\u006cf'; render()",
  };
  expect(new Session().update(files).report).toEqual(analyzeUsage(files));
});

it('reconciles value evidence after removing a promise method from the report', () => {
  const files = {
    'package.json': '{"dependencies":{"ink":"1"}}',
    'load.ts': "import('ink').then(ns=>{})",
  };
  const full = analyzeUsage(files);
  expect(full.sites.map((s) => s.state)).toEqual([
    'IMPORTED',
    'DEPENDENCY_DECLARED',
    'NOT_OBSERVED',
  ]);
  expect(new Session().update(files).report).toEqual(full);
});
it('rebuilds manifest coverage after edits, removals and package aliases across cached groups', () => {
  const session = new Session();
  const idle = {
    'idle.ts': 'export const x=1',
    'z.ts': "import type {draw} from 'ink';type T=typeof draw",
  };
  const manifest = {
    'package.json':
      '{"name":"@app/site","dependencies":{"ink":"1","alias":"npm:ink@1","paper":"*"}}',
  };
  const core = { ...idle, ...manifest };
  const first = { ...core, 'one.ts': "import {draw} from 'ink';draw()" };
  const second = { ...first, 'two.ts': "import {brush} from 'alias';brush()" };
  const replacement = {
    ...second,
    'package.json': '{"dependencies":{"alias":"npm:red@1","paper":"*","ink":"1"}}',
  };
  for (const files of [
    idle,
    core,
    first,
    second,
    replacement,
    second,
    first,
    core,
    idle,
    core,
    manifest,
    {},
    second,
  ]) {
    const full = analyzeUsage(files);
    const edit = session.update(files);
    expect(edit.report).toEqual(full);
    expect(session.update(files).report).toEqual(full);
    for (const name of Object.keys(files))
      expect([...edit.recomputed, ...edit.reused].filter((f) => f === name)).toHaveLength(1);
  }
});
it('invalidates cached diagnostics and coverage when disconnected groups merge or split', () => {
  const session = new Session();
  const shared = {
    'package.json': '{"dependencies":{"paint":"1"}}',
    'x.ts': "import {draw} from './tools';draw(",
    'idle.ts': 'export {}',
  };
  const joined = {
    ...shared,
    'tools.ts': "export {draw} from 'paint'",
    'z.ts': "import {draw} from './tools';draw()",
  };
  const split = { ...joined, 'x.ts': "import './missing'" };
  for (const files of [shared, joined, split, joined, shared]) {
    const result = session.update(files);
    expect(result.report).toEqual(analyzeUsage(files));
    const cached = session.update(files);
    expect(cached.recomputed).toEqual([]);
    expect(cached.reused.sort()).toEqual(Object.keys(files).sort());
  }
});

it('isolates repeated reports and reuse lists from caller mutations and insertion order', () => {
  const files: Record<string, string> = {
    'package.json': '{"dependencies":{"ink":"1","idle":"1"}}',
    'app.ts': "import {draw} from './api';draw()",
    'api.ts': "export {draw} from 'ink'",
    'idle.ts': 'const bad=',
  };
  const full = analyzeUsage(files);
  const session = new Session();
  const first = session.update(files);
  first.report.sites.length = 0;
  first.report.diagnostics.length = 0;
  const again = session.update(Object.fromEntries(Object.entries(files).reverse()));
  expect(again.report).toEqual(full);
  expect(again.recomputed).toEqual([]);
  expect(again.reused).toEqual(first.recomputed);
  again.reused.splice(0);
  for (const site of again.report.sites) site.reason = 'changed by caller';
  const last = session.update(files);
  expect(last.report).toEqual(full);
  expect(last.reused).toEqual(first.recomputed);
  delete files['api.ts'];
  files['different.ts'] = "export {draw} from 'paint'";
  expect(session.update(files).report).toEqual(analyzeUsage(files));
});

it('does not import inherited files or manifests into a snapshot', () => {
  const proto = {
    'package.json': '{"dependencies":{"alias":"npm:other@2"}}',
    'lib.ts': "export {draw} from 'hidden'",
  };
  const source = {
    'a.ts': "import {draw} from 'alias';draw()",
    'b.ts': 'export {}',
    'c.ts': 'export {}',
  };
  const inherited: Record<string, string> = Object.assign(Object.create(proto), source);
  const session = new Session();
  session.update({ ...source, ...proto });
  const result = session.update(inherited);
  expect(result.report).toEqual(analyzeUsage(source));
  expect([...result.reused, ...result.recomputed].sort()).toEqual(Object.keys(source));
});

it.each([
  ['.', { main: 'entry.ts' }],
  ['./', { types: './entry.ts' }],
  ['..', { typings: 'entry.ts' }],
  ['../', { main: './entry.js' }],
  ['../folder/..', { types: './entry.ts' }],
  ['/project', { main: 'entry.ts' }],
  ['.', { typesVersions: { '*': { '*': ['./entry.ts'] } } }],
  ['#internal', { imports: { '#internal': './entry.ts' } }],
  ['#imports', { imports: { '#imports': './entry.ts' } }],
  ['#sub/entry', { imports: { '#sub/*': './*.ts' } }],
] as const)(
  'retains the root manifest when finding incremental consumers via %s and %j',
  (specifier, metadata) => {
    const session = new Session();
    const view = specifier.startsWith('..') ? 'src/view.ts' : 'view.ts';
    const base = {
      'package.json': JSON.stringify(metadata),
      [view]: "import {draw} from '" + specifier + "';draw()",
      'idle.ts': "import {log} from 'logger';log()",
    };
    const entry = (pkg: string) => ({ ...base, 'entry.ts': "export {draw} from '" + pkg + "'" });
    const first = session.update(entry('ink'));
    expect(first.report.sites).toContainEqual(
      expect.objectContaining({ file: view, packageName: 'ink', state: 'STATIC_CALL_OBSERVED' }),
    );
    for (const files of [entry('other'), base, entry('third'), entry('ink')]) {
      const next = session.update(files);
      expect(next.report).toEqual(analyzeUsage(files));
      expect(next.recomputed).toContain(view);
      expect(next.reused).toEqual(['idle.ts']);
    }
  },
);
