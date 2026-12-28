import { describe, expect, it } from 'vitest';
import { analyzeFiles } from '@reachscope/typescript-analyzer';
import { analyzeVue, projectVue } from '../src/index.js';

const setup = (body: string, imports = "import {go,load} from 'ink';") =>
  `<script setup lang="ts">${imports}</script>\n<template>${body}</template>`;
it('keeps script calls and locates DOM diagnostics in the original malformed template', () => {
  const { entries, diagnostics } = analyzeVue(
    setup('\n<img a="b" a="c"/>', 'import {go} from "ink"; go();'),
    'views/Picture.vue',
  );
  expect(entries).toContainEqual(
    expect.objectContaining({
      state: 'STATIC_CALL_OBSERVED',
      file: 'views/Picture.vue',
      symbol: 'go',
      line: 1,
    }),
  );
  expect(diagnostics).toContainEqual(
    expect.objectContaining({ code: 'VUE_DOM', file: 'views/Picture.vue', line: 3, column: 12 }),
  );
});
function template(source: string) {
  const inventory = analyzeVue(source, 'src/File.vue');
  const entries = inventory.entries.filter((e) => e.method === 'vue-template');
  return {
    ...inventory,
    entries,
    calls: entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED').map((e) => e.symbol),
  };
}
describe('Vue projection', () => {
  it('maps both script and template uses to the original CRLF and UTF-16 columns', () => {
    const text = `<template>\r\n  <button @click="true &amp;&amp; act()">🌐 {{ act(1) }}</button>\r\n</template>\r\n<script setup lang="ts">\r\nimport { go as act } from 'ink';\r\nconst execute = () => act(0);\r\n</script>`;
    const r = analyzeVue(text, 'src/Test.vue');
    const sites = r.entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED');
    expect(sites).toHaveLength(3);
    for (const entry of sites)
      expect(text.split('\r\n')[entry.line - 1]?.slice(entry.column - 1, entry.column + 2)).toBe(
        'act',
      );
    expect(sites.map((e) => e.line)).toEqual([2, 2, 6]);
    expect(sites.map((e) => e.method)).toEqual(['vue-template', 'vue-template', 'vue-script']);
  });
  it('keeps reference-only event handlers separate from statements, directives and interpolation', () => {
    const r = template(
      setup('<button @click="go" @focus="go(); load()" :title="load()">{{ go() }}</button>'),
    );
    expect(r.calls).toEqual(['go', 'load', 'load', 'go']);
    expect(r.entries.filter((e) => e.state === 'REFERENCED')).toHaveLength(1);
  });
  it('honors v-if precedence and loop, slot and arrow scopes', () => {
    const r = template(
      setup(`<div v-if="go()" v-for="(go, index) in load()" :key="go()">{{ go() }}</div>
    <template #foo="{go}">{{ go() }}</template><button @click="(go) => go()" />{{ go() }}`),
    );
    expect(r.calls).toEqual(['go', 'load', 'go']);
    expect(r.diagnostics).toEqual([]);
  });
  it('handles a script setup composable, a computed expression and imported components', () => {
    const input = setup(
      '<list-card :title="title"/><Ui.Button/>',
      `import {computed} from 'vue';
    import {format,useTitle} from 'ink'; import ListCard from 'cards'; import * as Ui from '@demo/ui';
    const title=computed(()=>format(useTitle()));`,
    );
    const r = analyzeVue(input);
    expect(
      r.entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED').map((e) => e.symbol),
    ).toEqual(['computed', 'format', 'useTitle']);
    expect(
      r.entries.filter((e) => e.kind === 'component').map((e) => [e.packageName, e.symbol]),
    ).toEqual([
      ['cards', 'default'],
      ['@demo/ui', 'Button'],
    ]);
    expect(r.entries.filter((e) => e.method === 'vue-template' && e.packageName === 'vue')).toEqual(
      [],
    );
  });
  it('resolves methods, registered components, computed bodies and setup returns in the Options API', () => {
    const input = `<script lang="ts">import {draw,save,format} from 'ink'; import Card from 'cards';
   export default {components:{LocalCard:Card},methods:{paint:draw},computed:{title(){return format()}},
   setup(){const persist=save;return {go:persist}}}</script>
   <template><local-card @click="go()">{{paint()}} {{ title }}</local-card></template>`;
    const r = template(input);
    expect(r.calls).toEqual(['save', 'draw']);
    expect(r.entries.find((e) => e.kind === 'component')?.packageName).toBe('cards');
    expect(r.diagnostics).toEqual([]);
    expect(
      analyzeVue(input).entries.some(
        (e) =>
          e.method === 'vue-script' && e.symbol === 'format' && e.state === 'STATIC_CALL_OBSERVED',
      ),
    ).toBe(true);
  });
  it('does not expose module-only script imports, resolve runtime registrations or invent dynamic component names', () => {
    const r = template(
      `<script>import {go} from 'ink';export default {}</script><template>{{go()}}<UnknownCard/><component :is="active" /></template>`,
    );
    expect(r.calls).toEqual([]);
    expect(r.diagnostics.map((d) => d.code)).toEqual(
      expect.arrayContaining([
        'VUE_DYNAMIC_COMPONENT',
        'HIDDEN_TEMPLATE_BINDING',
        'UNRESOLVED_TEMPLATE',
      ]),
    );
  });
  it('skips v-pre and external blocks, reports preprocessing limitations', () => {
    expect(template(setup('<div v-pre>{{go()}}</div>')).calls).toEqual([]);
    expect(
      analyzeVue(
        '<template lang="pug">p foo</template><script src="./other.js"></script>',
      ).diagnostics.map((d) => d.code),
    ).toEqual(expect.arrayContaining(['VUE_SCRIPT', 'VUE_TEMPLATE']));
  });
  it('keeps local tsconfig aliases and barrel identity across SFC boundaries', () => {
    const r = analyzeFiles(
      {
        'tsconfig.json':
          '{"compilerOptions":{"paths":{"@/*":["src/*"]}},"include":["src/**/*.vue"]}',
        'src/bridge.ts': "export {go as submit} from 'ink';",
        'src/App.vue': setup('<button @click="submit()"/>', "import {submit} from '@/bridge';"),
      },
      { projectVue },
    );
    expect(r.diagnostics).toEqual([]);
    expect(r.entries.find((e) => e.method === 'vue-template')).toMatchObject({
      symbol: 'go',
      packageName: 'ink',
      file: 'src/App.vue',
    });
  });
  it('does not claim static calls from broken template code and keeps sibling expressions', () => {
    const r = template(setup('<span :title="go(" />{{ load() }}'));
    expect(r.diagnostics.length).toBeGreaterThan(0);
    expect(r.calls).toEqual(['load']);
  });
  it('reports unresolved object scopes without warning about local property names', () => {
    const r = template(setup('<p>{{missing.run()}} {{user.name}}</p>', "const user={name:'ok'};"));
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toContain('missing');
  });
});
it('resolves an explicit property from a local setup destructuring declaration', () => {
  const input =
    "<script>import * as p from 'palette';export default {setup(){const {mix:run}=p;return {run}}}</script><template>{{run()}}</template>";
  expect(template(input).calls).toEqual(['mix']);
});
it('reports unresolved injected globals without confusing Vue builtins', () => {
  const input = setup('<p>{{$theme.color()}} {{ $attrs.title }}</p>', 'const ok=true;');
  expect(template(input).diagnostics.map((d) => d.message)).toEqual([
    'No static binding for $theme',
  ]);
});

describe('decoded expression positions', () => {
  it.each([
    '<button @click="true &amp&amp go()"/>',
    '<button @click="true &#38&#38 go()"/>',
    '<button @click="true &#x26&#X26 go()"/>',
    '<span :value="\'&ampx\' &amp;&amp; go()"/>',
    '{{ "&ampx" && go() }}',
    '{{ "&#x1f601 &copy" && go() }}',
    '{{ "&NotEqualTilde;" && go() }}',
    '<div v-for="i of true &amp;&amp; go()"/>',
    '<div v-for="i of true &#38&#38 go()"/>',
    '<div v-for="(n = \'&amp;\') of go()"/>',
    '<div v-for="(go = \'&amp;\') of go()"/>',
    '<div v-for="x of go() &amp;&amp; go()"/>',
    '<div v-for="x of (\'🍋\' &amp;&amp; go())   "/>',
  ])('points to every original identifier in %s', (body) => {
    const input = setup(body);
    const calls = template(input).entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED');
    expect(calls.map(({ line, column, symbol }) => [line, column, symbol])).toEqual(
      [...('<template>' + body).matchAll(/go\(/g)].map((hit) => [2, hit.index + 1, 'go']),
    );
  });
});
