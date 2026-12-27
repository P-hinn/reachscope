import { transfer } from './transfer.js';
import { canonicalJson } from '@reachscope/shared';
import { Session, analyzeUsage, type Analysis } from '@reachscope/core/semantic';
import { procedures } from './methods.js';
import { summarize } from './metrics.js';
import { caseSchema, type Verdict, type TestCase, type Query } from './contracts.js';
import { corpusHash, loadCases } from './index.js';

const origins = [
  "import {paint as f} from '@reach-lab/ink';",
  "import * as api from '@reach-lab/ink'; const f=api.paint;",
  "const {paint:f}=require('@reach-lab/ink');",
  "import {paint} from '@reach-lab/ink';const f=paint;",
  "const f=require('@reach-lab/ink').paint;",
  "import * as lib from '@reach-lab/ink';const {paint:f}=lib;",
  "import * as lib from '@reach-lab/ink';const f=lib['paint'];",
  "import {paint as initial} from '@reach-lab/ink';const saved=initial;const f=saved;",
];
// Labels are fixed by construction. The last eight families are held out by form.
const families: [string, Verdict, string, string][] = [
  ['direct', 'CALL', '', "f('x')"],
  ['alias', 'CALL', 'const run=f;', "run('x')"],
  ['nested', 'CALL', 'const m={a:{run:f}};', "m.a.run('x')"],
  ['reference', 'NO_CALL', '', 'f'],
  ['computed', 'UNKNOWN', 'const m={f,other:String};', 'm[globalThis.key]()'],
  ['array', 'CALL', 'const a=[f,String];', 'a[0]()'],
  ['alternate', 'NO_CALL', 'const a=[f,String];', 'a[1]()'],
  ['conditional', 'UNKNOWN', 'const fn=globalThis.flag?f:String;', 'fn()'],
  ['nested-pattern', 'CALL', 'const {a:{b}}={a:{b:f}};', 'b()'],
  ['spread', 'CALL', 'const m={...{f}};', 'm.f()'],
  ['literal', 'CALL', "const k='r'; const m={run:f};", "m[k+'un']()"],
  ['shadow', 'NO_CALL', '', '((f)=>f())(String)'],
  ['escape', 'UNKNOWN', 'const o={f};globalThis.register(o);', 'o.f()'],
  ['side-value', 'NO_CALL', 'const m={run:String,f};', 'm.run()'],
  ['mutable', 'UNKNOWN', 'let run=f;if(globalThis.swap)run=String;', 'run()'],
  ['optional', 'CALL', 'const m={f};', 'm.f?.()'],
  ['tuple-pattern', 'CALL', 'const [,run]=[String,f];', 'run()'],
  ['choice-same', 'CALL', 'const run=globalThis.value?f:f;', 'run()'],
  ['factory', 'UNKNOWN', 'const m={f};', 'globalThis.pick(m)()'],
  ['parenthesized', 'CALL', 'const action={run:(f)};', "(action['run'])()"],
  ['nested-key', 'UNKNOWN', 'const o={a:{f,other:String}};', 'o.a[globalThis.field]()'],
  ['property-value', 'NO_CALL', 'const a={f};', 'a.f'],
  ['return-value', 'NO_CALL', 'const get=()=>f;', 'get()'],
  ['copy-override', 'CALL', 'const base={run:String};const copy={...base,run:f};', 'copy.run()'],
];
const frameworks = ['typescript', 'javascript', 'react', 'vue', 'nuxt', 'svelte'] as const;
export type Partition = 'development' | 'regression' | 'validation';
export function synthetic(split: Partition): TestCase[] {
  const cases: TestCase[] = [];
  const start = { development: 0, regression: 8, validation: 16 }[split];
  for (const [name, expected, body, expression] of families.slice(start, start + 8)) {
    for (const [i, origin] of origins.entries()) {
      for (const framework of frameworks) {
        const code = origin + '\n' + body + '\n';
        let file = 'index.ts',
          source = code + expression + ';';
        if (framework === 'javascript') file = 'index.js';
        if (framework === 'react') {
          file = 'View.tsx';
          source = code + 'export const view=<div>{' + expression + '}</div>';
        }
        if (framework === 'vue' || framework === 'nuxt') {
          file = framework === 'vue' ? 'View.vue' : 'pages/Home.vue';
          source =
            '<script setup lang="ts">' +
            code +
            '</script>\n<template><p>{{ ' +
            expression +
            ' }}</p></template>';
        }
        if (framework === 'svelte') {
          file = 'View.svelte';
          source = '<script>' + code + '</script>\n<p>{' + expression + '}</p>';
        }
        cases.push(
          caseSchema.parse({
            id: [split, framework, name, i + 1].join('-'),
            description: name + ' in ' + framework + ' via ' + origin,
            difficulty:
              split === 'development'
                ? 'basic'
                : split === 'regression'
                  ? 'intermediate'
                  : 'advanced',
            constructs: [framework, name],
            limitations: ['Static fixture only. Contexts share expression families.'],
            expected,
            files: { [file]: source },
            target: { packageName: '@reach-lab/ink', symbol: 'paint' },
          }),
        );
      }
    }
  }
  return cases;
}
export function predict(report: Analysis, target: Query['target']) {
  const hit = report.sites.find(
    (e) =>
      e.packageName === target.packageName &&
      e.symbol === target.symbol &&
      e.state === 'STATIC_CALL_OBSERVED',
  );
  const uncertain = report.sites.find(
    (e) => e.state === 'UNKNOWN' && [target.packageName, 'UNKNOWN'].includes(e.packageName),
  );
  const site = hit ?? uncertain;
  const diagnostic = report.diagnostics[0];
  const actual: Verdict = hit ? 'CALL' : uncertain || diagnostic ? 'UNKNOWN' : 'NO_CALL';
  return {
    actual,
    quality: site?.quality ?? (diagnostic ? 'UNKNOWN' : 'NOT_OBSERVED'),
    reason: site?.code ?? diagnostic?.code ?? 'NO_MATCHING_CALL',
  };
}
const keys = ['text', 'ast', 'semantic', 'crossFramework', 'incremental'] as const;
export function evaluate(cases: TestCase[]) {
  const rows = cases.map(({ id, files, target, expected, constructs }) => {
    const session = new Session();
    const support = { 'unchanged.ts': 'export const stable=1;' };
    const complete = { ...files, ...support };
    const first = Object.keys(files).find((f) => !f.endsWith('.json'));
    if (!first) throw new Error('Expected at least one source file');
    session.update({ ...complete, [first]: 'export const beforeEdit=1;' });
    const update = session.update(complete);
    const full = analyzeUsage(complete);
    const q = { files: complete, target };
    const outcomes = {
      text: procedures.text(q),
      ast: procedures.ast(q),
      semantic: procedures.semantic(q),
      crossFramework: predict(full, target),
      incremental: predict(update.report, target),
    };
    return {
      id,
      constructs,
      expected,
      outcomes,
      equal: canonicalJson(update.report) === canonicalJson(full),
      reused: update.reused.length,
      recomputed: update.recomputed.length,
    };
  });
  function scores(items: typeof rows) {
    return Object.fromEntries(
      keys.map((k) => [
        k,
        summarize(items.map((r) => ({ expected: r.expected, actual: r.outcomes[k].actual }))),
      ]),
    );
  }
  const calibration = Object.fromEntries(
    [...new Set(rows.map((r) => r.outcomes.crossFramework.quality))].sort().map((key) => {
      const sample = rows.filter((r) => r.outcomes.crossFramework.quality === key);
      return [
        key,
        {
          count: sample.length,
          correct: sample.filter((r) => r.expected === r.outcomes.crossFramework.actual).length,
          labels: sample.reduce<Record<string, number>>((acc, r) => {
            acc[r.expected] = (acc[r.expected] ?? 0) + 1;
            return acc;
          }, {}),
        },
      ];
    }),
  );
  return {
    count: rows.length,
    sha256: corpusHash(cases),
    metrics: scores(rows),
    calibration,
    equal: rows.filter((r) => r.equal).length,
    partial: rows.filter((r) => r.reused > 0).length,
    groups: Object.fromEntries(
      frameworks.map((f) => [f, scores(rows.filter((r) => r.constructs.includes(f)))]),
    ),
    rows,
  };
}
export function validation(mode: 'validation' | 'framework' | 'incremental') {
  const cases =
    mode === 'validation'
      ? [...synthetic('validation'), ...transfer()]
      : mode === 'framework'
        ? [...synthetic('development'), ...synthetic('regression')]
        : [...synthetic('regression'), ...loadCases('challenge')];
  return { schemaVersion: 2, mode, ...evaluate(cases) };
}
