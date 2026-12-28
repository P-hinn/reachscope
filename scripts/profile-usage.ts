import { deepStrictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { importOsv } from '../packages/advisory-importer/dist/index.js';
import { analyzeFiles, assess } from '../packages/core/dist/index.js';
import { AdvisoryDatabase } from '../packages/database/dist/index.js';
import {
  analyzeUsage,
  Session,
  components,
  review,
  compareApi,
} from '../packages/core/dist/v2/index.js';

const generate = (n: number, entry: (i: number) => [string, string]) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => entry(i)));
const src = generate(300, (i) => [
  'src/widget' + i + '.ts',
  "import {draw as d} from './api.js'; const box={x:{paid:d}}; box.x.paid(" + i + ');',
]);
src['src/api.ts'] = "export {draw} from '@lab/ink';";
const vue = generate(120, (i) => [
  'src/Widget' + i + '.vue',
  `<script setup lang="ts">import {draw as d} from '@lab/ink'; const x=${i}</script>\n<template>{{d(x)}}</template>`,
]);
const graph = generate(1200, (i) => ['x' + i + '.ts', "import {y} from './api.js';y(" + i + ');']);
graph['api.ts'] = "export {y} from '@lab/ink';";
const workspace: Record<string, string> = {};
for (let i = 0; i < 32; i++) {
  const path = 'packages/m' + i + '/';
  workspace[path + 'package.json'] = JSON.stringify({
    name: 'org' + i,
    dependencies: generate(48, (j) => ['alias' + j, 'npm:pkg' + i + '-' + j + '@4']),
  });
  for (let j = 0; j < 16; j++)
    workspace[path + 'call' + j + '.ts'] =
      `import {draw} from 'alias${j}';draw();import {run} from 'alias0';run();`;
}
const configured: Record<string, string> = {};

for (let i = 0; i < 64; i++) {
  const root = 'packages/project' + i + '/';
  configured[root + 'tsconfig.json'] = JSON.stringify({
    compilerOptions: { paths: { '@api': ['./src/bridge.ts'] } },
    include: ['src/**/*', 'app/**/*'],
    exclude: ['**/*.test.ts'],
  });
  configured[root + 'src/bridge.ts'] = "export {paint} from 'ink" + i + "'";
  for (let j = 0; j < 20; j++)
    configured[root + 'app/view' + j + '.ts'] = "import {paint} from '@api';paint(" + j + ')';
}
const declarations = Array.from(
  { length: 1000 },
  (_, i) => 'export function item' + i + '():void;',
).join(' ');
const changes = compareApi(declarations, 'export {};');
const calls = {
  'index.ts': Array.from(
    { length: 1000 },
    (_, i) => `import {item${i}} from '@lab/ink';item${i}();`,
  ).join('\n'),
};
const effects = analyzeUsage(calls);
const inventory = analyzeFiles(calls);
const advisoryControls = importOsv({
  id: 'CONTROL-NAMES',
  affected: [
    {
      package: { name: '@lab/ink', ecosystem: 'npm' },
      ecosystem_specific: { functions: Array.from({ length: 1000 }, (_, i) => 'item' + i) },
    },
  ],
});
const batch = generate(500, (i) => [
  'w' + i + '.ts',
  "import {paint} from 'ink';const a={paint};a.paint(" + i + ')',
]);
batch['package.json'] =
  '{"name":"@me/project","dependencies":{"ink":"1","paint":"2","unknown":"0"}}';
const revised = { ...batch, 'w0.ts': "import {paint} from 'ink';paint(10)" };
const initial = analyzeUsage(batch);
const expected = analyzeUsage(revised);
const revisions = Array.from({ length: 500 }, (_, i) =>
  importOsv({
    id: 'CONTROL-' + (i % 400),
    modified: i < 400 ? '2025-01-01T00:00:00Z' : '2025-06-02T00:00:00Z',
    affected: [
      {
        package: { name: 'pkg' + (i % 40), ecosystem: 'npm' },
        versions: ['1.0.0', '1.0.1'],
        ecosystem_specific: { functions: ['draw', 'visible', 'reset'] },
      },
    ],
  }),
).flat();
const digest = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const input = digest({
  calls,
  advisoryControls,
  src,
  vue,
  graph,
  workspace,
  configured,
  declarations,
  effects,
  batch,
  revised,
  revisions,
});
const samples: {
  name: string;
  elapsedMs: number;
  heapBytes: number;
  rssBytes: number;
  output: string;
}[] = [];
const warmups = 2;
const repetitions = 5;
for (let i = 0; i < repetitions + warmups; i++) {
  function measure<T>(name: string, run: () => T) {
    const t = performance.now();
    const result = run();
    const elapsedMs = performance.now() - t;
    const { heapUsed, rss } = process.memoryUsage();
    if (i >= warmups)
      samples.push({ name, elapsedMs, heapBytes: heapUsed, rssBytes: rss, output: digest(result) });
    return result;
  }
  measure('typescript-301', () => analyzeUsage(src));
  measure('vue-120', () => analyzeUsage(vue));
  measure('workspace-32', () => analyzeUsage(workspace));
  measure('configured-64', () => analyzeUsage(configured));
  measure('graph-1201', () => components(graph));
  measure('evidence-1000', () => assess(inventory, advisoryControls));
  measure('surface-1000', () => compareApi(declarations, 'export {};'));
  measure('review-1000', () => review('@lab/ink', changes, effects));
  const session = new Session();
  deepStrictEqual(
    measure('cold-500', () => session.update(batch).report),
    initial,
  );
  deepStrictEqual(
    measure('edit-500', () => session.update(revised).report),
    expected,
  );
  deepStrictEqual(
    measure('unchanged-500', () => session.update(revised).report),
    expected,
  );
  deepStrictEqual(
    measure('full-500', () => analyzeUsage(revised)),
    expected,
  );
  const db = new AdvisoryDatabase();
  try {
    measure('import-500', () => db.import(revisions));
    measure('stats-500', () => db.stats());
  } finally {
    db.close();
  }
}
process.stdout.write(JSON.stringify({ input, warmups, repetitions, samples }));
