import { strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { analyzeUsage, compareApi, Session } from '../packages/core/dist/v2/index.js';
import { z } from '../packages/shared/dist/index.js';

const scenarios = z.enum(['full', 'session', 'configs', 'surface']);
type Scenario = z.infer<typeof scenarios>;
const digest = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

function worker(scenario: Scenario) {
  if (!global.gc) throw new Error('Memory worker needs --expose-gc');
  const files: Record<string, string> = {};
  const edits: [string, string][] = [];
  if (scenario === 'configs') {
    for (let i = 0; i < 64; i++) {
      const dir = 'packages/module' + i + '/';
      files[dir + 'tsconfig.json'] = JSON.stringify({
        compilerOptions: { paths: { '@api': ['./api.ts'] } },
        include: ['**/*.ts'],
      });
      files[dir + 'api.ts'] = "export {paint} from 'ink" + i + "'";
      for (let j = 0; j < 20; j++)
        files[dir + 'view' + j + '.ts'] = "import {paint} from '@api';paint(" + j + ')';
    }
  } else if (scenario === 'surface') {
    const source = Array.from(
      { length: 2000 },
      (_, i) => 'export function run' + i + '(arg:string):number;',
    ).join('\n');
    files['a.d.ts'] = source;
    files['b.d.ts'] = source.replaceAll('arg:string', 'arg:number');
  } else {
    files['package.json'] = '{"dependencies":{"ink":"1","idle":"1"}}';
    for (let i = 0; i < 1000; i++)
      files['file' + i + '.ts'] =
        "import {paint} from 'ink';const box={paint};box.paint(" + i + ')';
    if (scenario === 'session')
      for (let i = 0; i < 50; i++)
        edits.push(['file' + i + '.ts', "import {paint} from 'ink';paint(" + i + ')']);
  }
  const input = digest({ files, edits });
  const evidence = createHash('sha256');
  global.gc();
  const heapBefore = process.memoryUsage().heapUsed;
  let result: unknown;
  let session: Session | undefined;
  if (scenario === 'surface') result = compareApi(files['a.d.ts'] ?? '', files['b.d.ts'] ?? '');
  else if (scenario === 'session') {
    session = new Session();
    const snapshot = { ...files };
    result = session.update(snapshot).report;
    for (const [name, text] of edits) {
      evidence.update(digest(result));
      snapshot[name] = text;
      result = session.update(snapshot).report;
    }
  } else result = analyzeUsage(files);
  global.gc();
  const heapAfter = process.memoryUsage().heapUsed;
  const maxRssBytes = process.resourceUsage().maxRSS * 1024;
  const output = evidence.update(digest(result)).digest('hex');
  // Keep the original inputs, result and session live through both samples.
  strictEqual(digest({ files, edits }), input);
  if (session)
    strictEqual(
      digest(session.update({ ...files, ...Object.fromEntries(edits) }).report),
      digest(result),
    );
  return { input, output, heapBefore, heapAfter, heapDelta: heapAfter - heapBefore, maxRssBytes };
}

if (process.argv[2] === '--worker') {
  process.stdout.write(JSON.stringify(worker(scenarios.parse(process.argv[3]))));
} else {
  const { withReference } = await import('./reference.ts');
  const { methodDigest, recorder } = await import('./research-tools.ts');
  const sample = z.strictObject({
    input: z.string().length(64),
    output: z.string().length(64),
    heapBefore: z.int().nonnegative(),
    heapAfter: z.int().nonnegative(),
    heapDelta: z.int(),
    maxRssBytes: z.int().positive(),
  });
  const rounds = 6;
  const variants = ['reference', 'current'] as const;
  const samples: (z.infer<typeof sample> & {
    variant: string;
    round: number;
    scenario: Scenario;
  })[] = [];
  withReference((dir) => {
    const script = 'scripts/memory-experiment.ts';
    copyFileSync(script, join(dir, script));
    for (const scenario of scenarios.options) {
      for (let round = 1; round <= rounds; round++) {
        for (const variant of round % 2 ? variants : variants.toReversed()) {
          const text = execFileSync(
            process.execPath,
            ['--expose-gc', script, '--worker', scenario],
            {
              cwd: variant === 'reference' ? dir : process.cwd(),
              encoding: 'utf8',
            },
          );
          samples.push({ scenario, variant, round, ...sample.parse(JSON.parse(text)) });
        }
      }
      console.log('Measured', scenario);
    }
  });
  const results = scenarios.options.map((scenario) => {
    const rows = samples.filter((r) => r.scenario === scenario);
    strictEqual(new Set(rows.map((r) => r.input)).size, 1);
    strictEqual(new Set(rows.map((r) => r.output)).size, 1);
    const medians = variants.map((variant) => {
      const values = rows.filter((r) => r.variant === variant);
      strictEqual(values.length, rounds);
      function median(key: 'heapBefore' | 'heapAfter' | 'heapDelta' | 'maxRssBytes') {
        const data = values.map((row) => row[key]).sort((a, b) => a - b);
        return ((data[rounds / 2 - 1] ?? 0) + (data[rounds / 2] ?? 0)) / 2;
      }
      return {
        heapBefore: median('heapBefore'),
        heapAfter: median('heapAfter'),
        heapDelta: median('heapDelta'),
        maxRssBytes: median('maxRssBytes'),
      };
    });
    return { scenario, reference: medians[0], current: medians[1] };
  });
  recorder(methodDigest(['memory-experiment']), false)('memory', {
    measuredAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model,
    rounds,
    results,
    samples,
  });
}
