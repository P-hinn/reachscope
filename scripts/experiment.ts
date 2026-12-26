import { deepStrictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadCases, methods, runBenchmark } from '../packages/benchmark/dist/index.js';
import { z } from '../packages/shared/dist/index.js';
import { controls } from './controls.ts';
import { locationExperiment } from './locations.ts';

const verify = process.argv.includes('--verify');
const dir = new URL(
  verify ? '../research/results/v1/' : '../artifacts/research/v1/',
  import.meta.url,
);
if (!verify) mkdirSync(dir, { recursive: true });
function publishLocal(name: string, value: unknown) {
  const result = JSON.stringify(value, null, 2) + '\n';
  const file = new URL(name, dir);
  if (verify)
    deepStrictEqual(result, readFileSync(file, 'utf8'), name + ' differs from archived result');
  else writeFileSync(file, result);
  console.log(name, createHash('sha256').update(result).digest('hex'));
}
const baseline = runBenchmark(undefined, undefined, true);
const stable = runBenchmark();
const challenge = runBenchmark(loadCases('challenge'), undefined, false, 'challenge');
deepStrictEqual(runBenchmark(), stable);
deepStrictEqual(runBenchmark(loadCases('challenge'), undefined, false, 'challenge'), challenge);
publishLocal('baseline.json', baseline);
publishLocal(
  'challenge-initial.json',
  runBenchmark(loadCases('challenge'), undefined, true, 'challenge'),
);
publishLocal('predictions.json', stable);
publishLocal('challenge.json', challenge);
publishLocal('runtime.json', { schemaVersion: 1, controls: controls() });

const locations = locationExperiment();
deepStrictEqual(locationExperiment(), locations);
publishLocal('locations.json', locations);

if (!verify) {
  const profile = z.strictObject({
    method: z.enum(methods),
    elapsedMs: z.number().nonnegative(),
    sampledPeakHeapBytes: z.int().nonnegative(),
    heapIncreaseBytes: z.int().nonnegative(),
    sampledPeakRssBytes: z.int().nonnegative(),
    rssIncreaseBytes: z.int().nonnegative(),
    predictions: z.array(z.enum(['CALL', 'NO_CALL', 'UNKNOWN'])),
  });
  const samples: (Omit<z.infer<typeof profile>, 'predictions'> & { iteration: number })[] = [];
  for (let iteration = 0; iteration < 5; iteration++) {
    const start = iteration % methods.length;
    for (const name of [...methods.slice(start), ...methods.slice(0, start)]) {
      const raw = execFileSync(
        process.execPath,
        ['--expose-gc', fileURLToPath(new URL('./profile.ts', import.meta.url)), name],
        { encoding: 'utf8' },
      );
      const { predictions, ...sample } = profile.parse(JSON.parse(raw));
      deepStrictEqual(
        predictions,
        stable.cases.map((item) => item.outcomes[name].actual),
      );
      samples.push({ iteration: iteration + 1, ...sample });
    }
  }
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const summary = methods.map((method) => {
    const rows = samples.filter((row) => row.method === method);
    return {
      method,
      elapsedMs: median(rows.map((r) => r.elapsedMs)),
      sampledPeakHeapBytes: median(rows.map((r) => r.sampledPeakHeapBytes)),
      sampledPeakRssBytes: median(rows.map((r) => r.sampledPeakRssBytes)),
      heapIncreaseBytes: median(rows.map((r) => r.heapIncreaseBytes)),
    };
  });
  const lock = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url));
  const environment = {
    node: process.version,
    platform: platform(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    lockfileSha256: createHash('sha256').update(lock).digest('hex'),
  };
  publishLocal('profiles.json', {
    schemaVersion: 1,
    measuredAt: new Date().toISOString(),
    corpusSha256: stable.corpusSha256,
    environment,
    repetitions: 5,
    samples,
    medians: summary,
  });
  console.table(summary);
}
