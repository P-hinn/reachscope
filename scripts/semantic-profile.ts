import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { deepStrictEqual } from 'node:assert';
import { Session, analyzeUsage } from '../packages/core/dist/v2/index.js';

// Keep measurements out of prediction digests. Alternate order after a cold start.
const files: Record<string, string> = Object.fromEntries(
  Array.from({ length: 40 }, (_, i) => [
    'part' + i + '.ts',
    "import {paint} from '@reach-lab/ink';paint(" + i + ');',
  ]),
);
const samples = [];
const session = new Session();
const timed = <T>(fn: () => T) => {
  const before = performance.now();
  const result = fn();
  const elapsedMs = performance.now() - before;
  const { heapUsed, rss } = process.memoryUsage();
  return { result, elapsedMs, heapUsed, rss };
};
for (let i = 0; i < 21; i++) {
  files['part0.ts'] = "import {paint} from '@reach-lab/ink';paint(" + i + ');';
  const full = () => timed(() => analyzeUsage(files));
  const edit = () => timed(() => session.update(files));
  const [d, e] =
    i % 2 ? [full(), edit()] : ((x: ReturnType<typeof edit>) => [full(), x] as const)(edit());
  deepStrictEqual(d.result, e.result.report);
  const { result: clean, ...D } = d;
  const { result: incremental, ...E } = e;
  samples.push({
    iteration: i,
    sites: clean.sites.length,
    reused: incremental.reused.length,
    D,
    E,
  });
}
const dir = 'artifacts/research/profiles/v2';
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + '/edits.json',
  JSON.stringify(
    {
      platform: process.platform,
      arch: process.arch,
      cpu: cpus()[0]?.model,
      node: process.version,
      sourceCount: Object.keys(files).length,
      samples,
    },
    null,
    2,
  ) + '\n',
);
for (const key of ['D', 'E'] as const) {
  const sorted = samples
    .slice(1)
    .map((s) => s[key].elapsedMs)
    .sort((a, b) => a - b);
  console.log(key, 'median milliseconds', ((sorted[9] ?? 0) + (sorted[10] ?? 0)) / 2);
}
