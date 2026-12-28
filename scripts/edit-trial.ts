import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { analyzeUsage, Session, type FileSet } from '../packages/core/dist/v2/index.js';

// The oracle is a fresh report after every step. Report hashes exclude all
// timing data. Repeated inputs are intentional when an edit reverses a change.
const inputs = createHash('sha256');
const outcomes = createHash('sha256');
const summaries = new Map<
  string,
  { steps: number; equal: number; reused: number; witnesses: string[] }
>();
function check(session: Session, files: FileSet, group: string, id: string) {
  inputs.update(JSON.stringify([group, id, files]) + '\n');
  const clean = analyzeUsage(files);
  const edit = session.update(files);
  const same = isDeepStrictEqual(clean, edit.report);
  outcomes.update(JSON.stringify([clean, edit.report, edit.reused, edit.recomputed]) + '\n');
  const stats = summaries.get(group) ?? {
    steps: 0,
    equal: 0,
    reused: 0,
    witnesses: [] as string[],
  };
  stats.steps++;
  if (same) stats.equal++;
  else if (stats.witnesses.length < 8) stats.witnesses.push(id);
  if (edit.reused.length) stats.reused++;
  summaries.set(group, stats);
}
const specs = [
  './a',
  './a.js',
  './a.ts',
  './a.mjs',
  './a.jsx',
  './a.cjs',
  './a/',
  './a/index',
  './a/index.js',
  './a/../a',
  './a/.',
  './a/index.tsx',
  './a/../',
  './a.tsx',
  './a.mts',
  './a.cts',
  './a.json',
  './a.d.ts',
  './%61',
  'a',
  '@demo/a',
  '.',
  './',
  '..',
  '../',
  '../a',
  '../a/',
  '../a.js',
  '/project/a',
  '/project/a.ts',
  '/project/a.js',
  '/project/a/',
  './a\\index',
  './\\u0061',
  './a/t/..',
  './a/../a/',
  './A',
  './a.test',
  './a.test.js',
  './a.js.ts',
  './a.ts/',
  './a.my/ext',
  './a.ts?raw',
  './a.js#tag',
  './a.js.map',
  './a.b/c',
  './a.cjsx',
];
const names = [
  'a.ts',
  'a.tsx',
  'a.js',
  'a.mjs',
  'a.mts',
  'a.cjs',
  'a.cts',
  'a/index.ts',
  'a.test.ts',
  'a.js.ts',
  'index.ts',
  'a.jsx',
  'a.jsx.ts',
  'a.json.ts',
  'a.my/ext.ts',
  'a.b/c/index.ts',
  'a.js/index.ts',
  'a.test/index.ts',
  'a/index.js',
  'a/index.tsx',
  'a.ts/index.ts',
];
for (const [i, spec] of specs.entries()) {
  const sourceList = [
    "import {render} from '" + spec + "'; render()",
    "export {render} from '" + spec + "';",
    "import * as p from '" + spec + "';p.render()",
    "import type {render} from '" + spec + "';type Fn=typeof render",
    "import/* hello */{render} from '" + spec + "';render()",
  ];
  for (const [j, src] of sourceList.entries()) {
    const session = new Session();
    const base = {
      [spec.startsWith('..') ? 'view/index.ts' : 'view.ts']: src,
      'idle.ts': 'export const x=1',
    };
    const nameset = j < 2 ? names : [names[i % names.length] ?? 'a.ts', 'a.ts', 'a/index.ts'];
    for (const key of nameset) {
      const files = { ...base, [key]: "export {render} from 'ink'" };
      check(session, files, 'substitution', [spec, j, key].join(' · '));
    }
  }
}
const loads = [
  "import {render} from './a';render()",
  'import {render} from "./a";render()',
  "import /*a*/ ('./a').then(m=>m.render())",
  "const key='./a';import /* hi */(key).then(m=>m.render())",
  "const key='./a';import//hi\n(key).then(m=>m.render())",
  "const key='./a';import /*c*/ (key)",
  "const m=await import('./a');m.render()",
  "import api = require('./a');api.render()",
  "import './a'",
  "export {default as render} from './a'",
  "import {render} from '\\x2e/a'; render()",
  "import {render} from '\\x2e/a.js'; render()",
  "import {render} from '.\\x2fa';render()",
  "import {render} from '/project/a';render()",
  "import {render} from 'self';render()",
  "import {render} from 'se\\u006cf'; render()",
];
for (const v of loads)
  for (const manifest of [
    '{"name":"self","main":"a.ts"}',
    '{"name":"self","main":"./a.ts","dependencies":{"ink":"1.0.0"}}',
    null,
  ]) {
    const s = new Session();
    for (const pkg of ['one', 'two']) {
      const files: Record<string, string> = {
        'view.ts': v,
        'a.ts': "export {render} from '" + pkg + "'",
        'idle.js': 'export {}',
      };
      if (manifest) files['package.json'] = manifest;
      check(s, files, 'loaders', [v, manifest, pkg].join(' · '));
    }
  }
const edits = new Session();
let seed = 23;
const rand = (n: number) => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed % n;
};
const varied: Record<string, string> = { 'entry.ts': "import {render} from './index';render()" };
const mods = [
  'index',
  'a',
  'b',
  'c',
  'd',
  'tools/index',
  'e',
  'tools/view',
  'f',
  'tools/unit',
  'index2',
  'z',
];
const versions = (name: string, v: number) => [
  'export {}',
  "export {render} from 'ink';",
  "export {render} from 'paint';",
  "export {render} from './" + name + "';",
  "import {render} from './" + name + ".js'; render()",
  "export * from './" + name + "';",
  "export * from '.';",
  "import {render} from '..';render()",
  "import * as a from './" + name + "';a.render()",
  'export const render=1',
  "import {render} from './tools/'; render()",
  "import {render} from './missing';render()",
  "import {render} from './" + name + "';render(",
  "export {render} from 'ink/" + v + "'",
  null,
];
for (let i = 0; i < 1400; i++) {
  const key = mods[rand(mods.length)] + '.ts',
    list = versions(mods[rand(mods.length)] ?? 'a', i),
    value = list[rand(list.length)];
  if (value == null) delete varied[key];
  else varied[key] = value;
  if (i % 53 === 1)
    varied['package.json'] = '{"dependencies":{"ink":"1","paint":"2","unknown":"0"}}';
  if (i % 53 === 27) delete varied['package.json'];
  check(edits, varied, 'edits', i + ' · ' + key);
}

if (process.argv.includes('--extended')) {
  // New streams switch between independent components and project-wide
  // resolution, invalid syntax, shadowing, projection boundaries and cycles.
  const variants: Record<string, (string | null)[]> = {
    'package.json': [
      null,
      '{}',
      '{',
      '{"name":"workspace","main":"index.ts"}',
      '{"dependencies":{"alias":"npm:ink@1","ink":"1","extra":"*"}}',
    ],
    'tsconfig.json': [
      null,
      null,
      '{}',
      '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
      '{"extends":"./missing"}',
    ],
    'src/ui.ts': [
      "export {render} from 'alias'",
      "export {render} from 'ink/sub'",
      "export {render} from '../index'",
      'export const render=()=>1',
      null,
    ],
    'index.ts': [
      "export {render} from 'ink'",
      "export {render} from './src/ui.js'",
      "export * from './src'",
      "export * from './'",
      'export const render=undefined',
      null,
    ],
    'src/index.ts': [
      "export {render} from './ui.js'",
      "export {render} from '../'",
      "export {render} from 'print'",
      null,
    ],
    'src/App.vue': [
      null,
      null,
      "<script setup>import {render} from '@/ui';</script><template>{{render()}}</template>",
      "<script>import {render} from 'ink';export default {setup(render){return {render}}}</script><template>{{render()}}</template>",
    ],
    'src/View.svelte': [
      null,
      null,
      "<script>import {render} from '..'</script>{#if active}{render()}{/if}",
      "<script>import {render} from 'ink'</script>{#each list as render}{render()}{/each}",
    ],
    'main.tsx': [
      "import {render as Card} from './src';export const app=<Card/>",
      "import {render} from './';export const app=<button onClick={render}/>",
      "import {render} from 'workspace';export const app=<i>{render()}</i>",
      null,
    ],
    'consumer.js': [
      "let {render}=require('ink');render()",
      "import('./src/ui').then(m=>m.render())",
      "import {render} from 'ink';const a={render};a.render=other;a.render()",
      "import {render} from './src/ui';render(",
      null,
    ],
    'lib.ts': [
      'export function run(cb:()=>void){cb()}',
      'export function run(cb:()=>void){cb=other;cb()}',
      'export const run=(cb:()=>void)=>cb()',
      null,
    ],
    'hook.ts': [
      "import {run} from './lib';import {render} from 'paint';run(render)",
      "import {run} from './lib';import {render} from './src';run(render);run(other)",
      null,
    ],
  };
  const names = Object.keys(variants);
  for (let trial = 0; trial < 24; trial++) {
    seed = 0x5ca1e + trial;
    const session = new Session();
    const files: Record<string, string> = { 'unchanged.ts': "import {log} from 'logs';log()" };
    for (let i = 0; i < 1000; i++) {
      const path = names[rand(names.length)];
      const list = path && variants[path];
      if (!path || !list) throw new Error('Empty edit group');
      const value = list[rand(list.length)];
      if (value == null) delete files[path];
      else files[path] = value;
      if (i % 51 === 50) {
        // Re-enable partitioning for at least one transition per cycle.
        for (const key of ['tsconfig.json', 'src/App.vue', 'src/View.svelte', 'consumer.js'])
          delete files[key];
      }
      check(session, files, 'mixed', trial + '/' + i + ' · ' + path);
    }
  }
}
// A root manifest can contribute a directory entry, private imports and
// self-references even when no source imports the package name verbatim.
if (process.argv.includes('--extended')) {
  const manifests = [
    { name: 'self', main: 'entry.ts' },
    { typings: './entry.ts' },
    { types: 'entry.ts' },
    { main: 'entry.js' },
    { typesVersions: { '*': { '*': ['./entry.ts'] } } },
    { imports: { '#data': './entry.ts' } },
    { imports: { '#local/*': './*.ts' } },
    { name: 'self', exports: { '.': './entry.ts' } },
    { name: 'self', exports: { './*': './*.ts' } },
    { name: 'self', imports: { '#data': { types: './entry.ts', default: './index.ts' } } },
    { name: 'self', main: 'index.ts', dependencies: { alias: 'npm:kit@1' } },
    { name: 'self', source: 'entry.ts' },
    { name: 'self', main: 'entry.ts', types: 'index.ts' },
    { name: 'self', exports: './index.ts' },
    { name: 'self', dependencies: { '@other/util': '1', alias: 'npm:kit@1' } },
  ];
  const specs = [
    '.',
    '..',
    './',
    '../',
    '../.',
    '/project',
    '../app/..',
    './entry',
    '../entry.js',
    './entry.js',
    '#local/entry',
    '#data',
    'self',
    'self/entry',
    'alias',
    '@other/util',
  ];
  const forms: ((name: string) => string)[] = [
    (p) => `import {draw} from '${p}';draw()`,
    (p) => `export {draw} from '${p}'`,
    (p) => `import * as p from '${p}';p.draw()`,
    (p) => `import {draw as Box} from '${p}';export const panel=<Box/>`,
    (p) => `import type {draw} from '${p}';export type View=typeof draw`,
  ];
  for (const [k, extra] of manifests.entries())
    for (const spec of specs)
      for (const [i, form] of forms.entries()) {
        const view = spec.startsWith('..') ? 'view/view.tsx' : 'view.tsx';
        const root = {
          [view]: form(spec),
          'package.json': JSON.stringify(extra),
          'idle.ts': "import {log} from 'log';log()",
        };
        const s = new Session();
        const a = { 'entry.ts': "export {draw} from 'one'" },
          b = { 'index.ts': "export {draw} from 'two'" },
          c = { 'entry.ts': "export {draw} from 'three'" };
        for (const [j, added] of [{}, a, { ...a, ...b }, { ...b, ...c }, b, c, {}, b].entries()) {
          const files = { ...root, ...added };
          check(s, files, 'manifest', [k, spec, i, j].join(' · '));
        }
      }
}
const totals = [...summaries.values()];
process.stdout.write(
  JSON.stringify(
    {
      inputSha256: inputs.digest('hex'),
      outcomeSha256: outcomes.digest('hex'),
      steps: totals.reduce((n, x) => n + x.steps, 0),
      equal: totals.reduce((n, x) => n + x.equal, 0),
      groups: Object.fromEntries(summaries),
    },
    null,
    2,
  ) + '\n',
);
