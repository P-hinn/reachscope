import { expect, it } from 'vitest';
import { analyzeUsage, Session } from '../src/v2/index.js';
it('preserves framework bindings and coordinates', () => {
  const sites = analyzeUsage({
    'a.tsx': "import {Box as B} from 'ui';const app=<B/>",
    'view.svelte': "<script>import {draw} from 'ink'</script>\n<p>{draw()}</p>",
    'pages/Home.vue':
      "<script setup>import {draw} from 'ink'</script>\n<template>{{draw()}}</template>",
  }).sites;
  for (const shape of [
    { adapter: 'react', kind: 'component', symbol: 'Box' },
    { adapter: 'svelte', line: 2, column: 5, symbol: 'draw' },
    { adapter: 'nuxt', line: 2, column: 13, symbol: 'draw' },
  ])
    expect(sites).toContainEqual(expect.objectContaining(shape));
});
it('invalidates connected components and reuses independent modules', () => {
  const s = new Session();
  const files = {
    'a.ts': "export {paint} from 'art'",
    'b.ts': "import {paint} from './a'; paint()",
    'c.js': "import {c} from 'other';c()",
  };
  s.update(files);
  const changed = { ...files, 'a.ts': "export {paint} from 'new'" };
  const next = s.update(changed);
  expect(next.reused).toEqual(['c.js']);
  expect(next.report).toEqual(analyzeUsage(changed));
  const removed = { 'b.ts': files['b.ts'] };
  expect(s.update(removed).report).toEqual(analyzeUsage(removed));
  expect(s.update({}).report).toEqual(analyzeUsage({}));
});
it('keeps generated Vue captures distinct from mutable objects', () => {
  const result = analyzeUsage({
    'Page.vue':
      "<script>import * as p from 'ink'; export default {setup(){return {api:p}}}</script><template>{{api.draw()}}</template>",
  });
  expect(result.sites).toContainEqual(
    expect.objectContaining({ state: 'STATIC_CALL_OBSERVED', symbol: 'draw' }),
  );
});
it('resolves final explicit properties in projected expressions', () => {
  const result = analyzeUsage({
    'Page.vue':
      "<script setup>import {draw} from 'ink';const obj={...other,draw}</script><template>{{obj.draw()}}</template>",
  });
  expect(result.sites).toContainEqual(
    expect.objectContaining({ state: 'STATIC_CALL_OBSERVED', symbol: 'draw' }),
  );
});
it('reuses unchanged sources under a common manifest and merges coverage', () => {
  const session = new Session();
  const shared = {
    'package.json': '{"dependencies":{"ink":"1","paper":"2"}}',
    'idle.ts': "import {log} from 'logs';log()",
  };
  session.update({ ...shared, 'a.ts': 'export {}' });
  const files = { ...shared, 'a.ts': "import {paint} from 'ink';paint()" };
  const next = session.update(files);
  expect(next.report).toEqual(analyzeUsage(files));
  expect(next.reused).toContain('idle.ts');
  expect(session.update(shared).report).toEqual(analyzeUsage(shared));
});
it('reports unsupported template scopes without attributing shadowed calls', () => {
  const report = analyzeUsage({
    'Card.svelte': "<script>import {draw} from 'ink'</script>{#each items as draw}{draw()}{/each}",
  });
  expect(report.diagnostics.map((d) => d.code)).toContain('SVELTE_SCOPE');
  expect(report.sites.some((s) => s.state === 'STATIC_CALL_OBSERVED')).toBe(false);
});
it('discards stale edges and protects cached observations from callers', () => {
  const session = new Session();
  const view = { 'view.ts': "import {render} from './api';render()" };
  for (const tree of [
    view,
    { ...view, 'api.ts': "export {render} from 'pkg'" },
    { ...view, 'api.ts': "export {render} from './view'" },
    view,
  ]) {
    const first = session.update(tree);
    expect(first.report).toEqual(analyzeUsage(tree));
    first.report.sites.length = 0;
    expect(session.update(tree).report).toEqual(analyzeUsage(tree));
  }
});

it('skips commented Svelte scripts and styles while preserving UTF-16 template offsets', () => {
  const r = analyzeUsage({
    'View.svelte':
      "<!-- <script>import {fake} from 'bad';fake()</script> -->\r\n<script>import {real} from 'ok'</script>\r\n<style>/* <script>fake()</script> */</style>\r\n🌱{real()}",
  });
  expect(r.diagnostics).toEqual([]);
  expect(r.sites.some((s) => s.packageName === 'bad')).toBe(false);
  expect(r.sites).toContainEqual(
    expect.objectContaining({
      packageName: 'ok',
      file: 'View.svelte',
      symbol: 'real',
      line: 4,
      column: 4,
      state: 'STATIC_CALL_OBSERVED',
    }),
  );
});

it('never associates a call in an unclosed Svelte comment with an active binding', () => {
  const r = analyzeUsage({
    'App.svelte': "<script>import {draw} from 'ink'</script><!-- {draw()}",
  });
  expect(r.sites.some((s) => s.state === 'STATIC_CALL_OBSERVED')).toBe(false);
  expect(r.diagnostics).toContainEqual(expect.objectContaining({ code: 'SVELTE_SCOPE' }));
});

it('maps Svelte conditional branches and their guards without inferring which branch runs', () => {
  const r = analyzeUsage({
    'Panel.svelte': [
      "<script lang='ts'>import {visible,draw,reset} from 'ink'</script>",
      '{#if visible()}<p>{draw()}</p>',
      '{:else if visible()}{#if enabled}{reset()}{/if}',
      '{:else}🌐{draw()}{/if}',
    ].join('\r\n'),
  });
  expect(r.diagnostics).toMatchObject([
    { code: 'UNRESOLVED_TEMPLATE', file: 'Panel.svelte', line: 3, column: 26 },
  ]);
  expect(
    r.sites
      .filter((s) => s.state === 'STATIC_CALL_OBSERVED')
      .map((s) => [s.symbol, s.line, s.column]),
  ).toEqual([
    ['visible', 2, 6],
    ['draw', 2, 20],
    ['visible', 3, 11],
    ['reset', 3, 35],
    ['draw', 4, 11],
  ]);
});
it.each([
  '{#if active}{draw()}',
  '{:else}{draw()}',
  '{#if x}{:else}{:else if y}{draw()}{/if}',
  '{#await x}{draw()}{/await}',
  '{#each items as draw}{draw()}{/each}',
  '{#if active}{@const draw = local}{draw()}{/if}',
])('refuses to project an ambiguous or broken Svelte block %s', (markup) => {
  const r = analyzeUsage({ 'A.svelte': "<script>import {draw} from 'ink'</script>" + markup });
  expect(r.sites.some((s) => s.state === 'STATIC_CALL_OBSERVED')).toBe(false);
  expect(r.diagnostics.map((d) => d.code)).toContain('SVELTE_SCOPE');
});
it('does not mask script string literals containing comment markup', () => {
  const report = analyzeUsage({
    'A.svelte': "<script>const text='<!--';import {draw} from 'ink'</script>{draw()}",
  });
  expect(report.sites).toContainEqual(
    expect.objectContaining({ state: 'STATIC_CALL_OBSERVED', packageName: 'ink' }),
  );
});
it('keeps Vue and Svelte paths separate without reserved double extensions', () => {
  const r = analyzeUsage({
    'Box.svelte.vue': "<script setup>import {draw} from 'ink';draw()</script>",
    'Box.svelte': "<script>import {draw} from 'paint'</script>{draw()}",
  });
  expect(
    r.sites
      .filter((s) => s.state === 'STATIC_CALL_OBSERVED')
      .map((s) => [s.file, s.adapter, s.packageName]),
  ).toEqual([
    ['Box.svelte', 'svelte', 'paint'],
    ['Box.svelte.vue', 'vue', 'ink'],
  ]);
});

it.each([
  'setup(paint){return {paint}}',
  'setup({paint}){return {paint}}',
  'setup({paint: value}){return {paint:value}}',
  'setup(){function paint(){}; return {paint}}',
  'setup(){const {paint=String}=local;return {paint}}',
  'setup(){const {x:{paint}}=local;return {paint}}',
  'setup(){const paint=other;const alias=paint;return {paint:alias}}',
  'setup(){if(flag)return {paint:other};return {paint}}',
  'setup(){return {paint,...other}}',
  'setup(){return {paint,[key]:other}}',
  'methods:{paint},...base',
  'methods:{paint,...mixin}',
])('does not leak an outer Vue binding across %s', (options) => {
  const report = analyzeUsage({
    'Panel.vue':
      "<script>import {paint} from 'ink';export default {" +
      options +
      '}</script>\n<template>{{paint()}}</template>',
  });
  expect(report.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED' && s.line === 2)).toEqual(
    [],
  );
});
it.each([
  'setup(){const a=tools.paint;const b=a;return {paint:b}}',
  'setup(){const {palette:{paint:fn}}=tools;return {paint:fn}}',
  'setup(){return {...other,paint:tools.paint}}',
  'methods:{...mixin, paint:tools.paint}',
])('retains explicit final Vue aliases in %s', (options) => {
  const report = analyzeUsage({
    'Panel.vue':
      "<script>import * as tools from 'ink';export default {" +
      options +
      '}</script>\n<template>{{paint()}}</template>',
  });
  expect(report.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toMatchObject([
    {
      line: 2,
      column: 13,
      symbol: options.includes('palette') ? 'palette.paint' : 'paint',
      packageName: 'ink',
    },
  ]);
});
it('does not count a closing JSX tag as a second component reference', () => {
  const r = analyzeUsage({
    'App.tsx':
      "import {Box} from 'ui';import * as Kit from 'kit';const Page=()=> <Box><Kit.Card>ok</Kit.Card></Box>",
  });
  expect(r.sites.filter((s) => s.state === 'REFERENCED').map((s) => [s.kind, s.symbol])).toEqual([
    ['component', 'Box'],
    ['component', 'Card'],
  ]);
});

it.each(['#imports', '#app'])(
  'keeps explicit unresolved Nuxt bindings and template positions for %s',
  (specifier) => {
    const report = analyzeUsage({
      'pages/A.vue': `<script setup lang="ts">import {useFetch as read} from '${specifier}'</script>\n<template>{{read('/local')}}</template>`,
    });
    expect(report.diagnostics.map((d) => d.code)).toContain('UNRESOLVED_MODULE');
    expect(report.sites).toContainEqual(
      expect.objectContaining({
        adapter: 'nuxt',
        packageName: 'UNKNOWN',
        specifier,
        symbol: 'useFetch',
        code: 'NUXT_AUTO_IMPORT',
        state: 'UNKNOWN',
        quality: 'UNKNOWN',
        line: 2,
        column: 13,
      }),
    );
    expect(report.sites.every((s) => s.state === 'UNKNOWN')).toBe(true);
  },
);

it('honours local path mappings before classifying a virtual Nuxt binding', () => {
  const report = analyzeUsage({
    'tsconfig.json': '{"compilerOptions":{"paths":{"#imports":["./generated.ts"]}}}',
    'generated.ts': "export {send as useFetch} from 'transport'",
    'app.ts': "import {useFetch} from '#imports'; useFetch()",
  });
  expect(report.sites).toContainEqual(
    expect.objectContaining({
      packageName: 'transport',
      symbol: 'send',
      state: 'STATIC_CALL_OBSERVED',
    }),
  );
  expect(report.diagnostics).toEqual([]);
});

it('retains the write reason on an uncertain JSX member', () => {
  const report = analyzeUsage({
    'card.tsx':
      "import {Card} from 'ui';const views={Card};views.Card=other;\nexport const app=<views.Card/>;",
  });
  expect(report.sites.filter((s) => s.line === 2)).toEqual([
    expect.objectContaining({
      packageName: 'ui',
      symbol: 'Card',
      kind: 'component',
      quality: 'UNKNOWN',
      state: 'UNKNOWN',
      code: 'WRITE_OR_ESCAPE',
    }),
  ]);
});

it.each(['vue', 'svelte'])('maps explicit config files to original .%s paths', (ext) => {
  const file = 'ui/Panel.' + ext;
  const source =
    ext === 'vue'
      ? '<script setup>import {paint} from "@api"</script><template>{{paint()}}</template>'
      : '<script>import {paint} from "@api"</script><p>{paint()}</p>';
  const data = {
    'tsconfig.json': JSON.stringify({
      compilerOptions: { paths: { '@api': ['./api.ts'] } },
      files: [file],
    }),
    'api.ts': "export {render as paint} from 'ui-kit'",
    [file]: source,
  };
  expect(analyzeUsage(data).sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toMatchObject([
    { file, packageName: 'ui-kit', symbol: 'render', column: source.indexOf('paint(') + 1 },
  ]);
});
