import type { TestCase, Verdict } from './contracts.js';

// A second collection after the generated families had been inspected.
// Handwritten cases use different names and shapes. Labels are static questions.
const rows: [string, Verdict, string, string][] = [
  [
    'injected-single',
    'CALL',
    'app.ts',
    "import {paint} from '@reach-lab/ink';function stage<T>(run:()=>T){return run()} stage(paint)",
  ],
  [
    'injected-dual',
    'UNKNOWN',
    'app.js',
    "import {paint} from '@reach-lab/ink';function stage(run){return run()} stage(paint);stage(String)",
  ],
  [
    'injected-record',
    'CALL',
    'app.ts',
    "import {paint} from '@reach-lab/ink';const use=(ctx:{fn:()=>void})=>ctx.fn();use({fn:paint})",
  ],
  [
    'overloaded-callback',
    'CALL',
    'app.ts',
    "import {paint} from '@reach-lab/ink';function call(cb:()=>void):void;function call(cb:()=>void){cb()}call(paint)",
  ],
  ['then-import', 'CALL', 'app.ts', "import('@reach-lab/ink').then(({paint})=>paint('a'))"],
  [
    'async-import',
    'CALL',
    'app.ts',
    "async function draw(){const {paint:brush}=await import('@reach-lab/ink');brush('a')}",
  ],
  [
    'key-list',
    'UNKNOWN',
    'app.js',
    "import * as tools from '@reach-lab/ink';const keys=['paint','erase'];tools[keys[which]]()",
  ],
  [
    'namespace-in-array',
    'CALL',
    'app.tsx',
    "import * as pkg from '@reach-lab/ink';const lib=[pkg];export const Page=()=> <em>{lib[0].paint('red')}</em>",
  ],
  [
    'shadow-in-handler',
    'NO_CALL',
    'app.tsx',
    "import {paint} from '@reach-lab/ink';export const Page=()=> <button onClick={paint=>paint()}/>",
  ],
  [
    'component-value',
    'NO_CALL',
    'app.tsx',
    "import {paint as Icon} from '@reach-lab/ink';export const Logo=()=> <Icon/>",
  ],
  [
    'bare-handler',
    'NO_CALL',
    'app.vue',
    "<script setup>import {paint as brush} from '@reach-lab/ink'</script><template><button @click='brush'/></template>",
  ],
  [
    'template-destructure',
    'CALL',
    'pages/Canvas.vue',
    "<script setup>import {paint} from '@reach-lab/ink';const {ui:{run}}={ui:{run:paint}}</script><template>{{run('red')}}</template>",
  ],
  [
    'svelte-block',
    'CALL',
    'app.svelte',
    "<script>import {paint} from '@reach-lab/ink'</script>{#if active}<p>{paint('a')}</p>{/if}",
  ],
  [
    'virtual-module',
    'UNKNOWN',
    'pages/Paint.vue',
    "<script setup>import {paint} from '#imports'</script><template>{{paint()}}</template>",
  ],
  [
    'type-erasure',
    'NO_CALL',
    'app.ts',
    "import type {paint} from '@reach-lab/ink';type Brush=typeof paint;",
  ],
  [
    'reflect-bind',
    'UNKNOWN',
    'app.ts',
    "import * as lib from '@reach-lab/ink';const fn=Reflect.get(lib,operation);fn()",
  ],
];
export const transfer = (): TestCase[] =>
  rows.map(([name, expected, file, code]) => ({
    id: 'transfer-' + name,
    expected,
    files: { [file]: code },
    target: { packageName: '@reach-lab/ink', symbol: 'paint' },
    constructs: [name],
    description: name,
    difficulty: 'advanced',
    limitations: ['One static query per fixture. No program execution or independent reviewer.'],
  }));
