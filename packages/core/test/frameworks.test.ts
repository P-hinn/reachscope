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
