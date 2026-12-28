import { deepStrictEqual, strictEqual } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  evaluate,
  synthetic,
  loadCases,
  transfer,
  runBenchmark,
} from '../packages/benchmark/dist/index.js';
import { analyzeUsage } from '../packages/core/dist/v2/index.js';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { canonicalJson, z } from '../packages/shared/dist/index.js';
import { unmark, compareSites, locationExperiment } from './locations.ts';
import { independent } from './transfer.ts';
import { controls as runtimeControls } from './controls.ts';
import { methodDigest, recorder, hash, outputDir, json, read } from './research-tools.ts';

const verify = process.argv.includes('--verify');
const record = recorder(
  methodDigest(['semantic-experiment', 'transfer', 'controls', 'locations']),
  verify,
);
if (!verify) mkdirSync(outputDir + '/raw', { recursive: true });

// Verify compatibility separately from replaying the old implementation.
const stress = loadCases('challenge');
const v1 = {
  baseline: runBenchmark(undefined, undefined, true),
  predictions: runBenchmark(),
  'challenge-initial': runBenchmark(stress, undefined, true, 'challenge'),
  challenge: runBenchmark(stress, undefined, false, 'challenge'),
  runtime: { schemaVersion: 1, controls: runtimeControls() },
};
for (const [file, value] of Object.entries(v1))
  deepStrictEqual(value, json('research/results/v1/' + file + '.json'), file);
record('compatibility', {
  v1: Object.fromEntries(
    Object.entries(v1).map(([name, value]) => [name, hash(canonicalJson(value))]),
  ),
});

const seen = new Set<string>();
for (const split of ['development', 'regression', 'validation', 'transfer', 'challenge'] as const) {
  const data =
    split === 'challenge'
      ? loadCases('challenge')
      : split === 'transfer'
        ? transfer()
        : synthetic(split);
  if (split !== 'challenge')
    deepStrictEqual(data, JSON.parse(read('research/benchmarks/v2/' + split + '.json')));
  for (const row of data) {
    const key = canonicalJson(row.files);
    strictEqual(seen.has(key), false);
    seen.add(key);
  }
  const result = evaluate(data);
  strictEqual(result.count, result.equal);
  const old = z
    .object({
      sha256: z.string(),
      rows: z.array(z.looseObject({ id: z.string(), expected: z.string() })),
    })
    .parse(json('research/results/v2/revised/' + split + '.json'));
  strictEqual(result.sha256, old.sha256);
  const { rows, ...summary } = result;
  deepStrictEqual(
    rows.map(({ id, expected }) => [id, expected]),
    old.rows.map(({ id, expected }) => [id, expected]),
  );
  // Preserve all predictions by hashing the complete table and recording every
  // changed row against the versioned v2 table. Raw copies stay in artifacts.
  const changed = rows.filter((row, i) => !isDeepStrictEqual(row, old.rows[i]));
  const rowsSha256 = hash(canonicalJson(rows));
  if (!verify)
    writeFileSync(outputDir + '/raw/' + split + '.json', JSON.stringify(result, null, 2) + '\n');
  record(split, { ...summary, rowsSha256, changed });
}
const fixtures = z
  .array(z.object({ id: z.string(), files: z.record(z.string(), z.string()) }))
  .parse(JSON.parse(read('research/benchmarks/locations-v1.json')));
const locations = fixtures.map(({ id, files }) => {
  const samples = Object.entries(files).map(([name, value]) => ({ name, ...unmark(name, value) }));
  const inputs = Object.fromEntries(samples.map((s) => [s.name, s.plain]));
  const sites = analyzeUsage(inputs)
    .sites.filter(
      (s) => s.state === 'STATIC_CALL_OBSERVED' && s.packageName.startsWith('@reach-lab/'),
    )
    .map(({ file, line, column, packageName, symbol }) => ({
      file,
      line,
      column,
      packageName,
      symbol,
    }));
  return {
    id,
    ...compareSites(
      samples.flatMap((s) => s.expected),
      sites,
    ),
  };
});
const historical = locationExperiment();
const missing = locations.reduce((n, r) => n + r.missing.length, 0);
const tp = locations.reduce((n, r) => n + r.expected.length, 0) - missing;
const fp = locations.reduce((n, r) => n + r.extra.length, 0);
record('locations', {
  C: historical.metrics,
  cRowsSha256: hash(canonicalJson(historical.cases)),
  D: { tp, fp, fn: missing, recall: tp / (tp + missing) },
  locations,
});
const controls: [string, string, string, number, number][] = [
  ['eslint@10.17.0', 'eslint/lib/eslint/eslint-helpers.js', 'is-glob', 196, 9],
  ['eslint@10.17.0', 'eslint/lib/eslint/eslint-helpers.js', 'glob-parent', 611, 39],
  [
    'glob-parent@6.0.2',
    '.pnpm/glob-parent@6.0.2/node_modules/glob-parent/index.js',
    'is-glob',
    74,
    10,
  ],
  ['is-glob@4.0.3', '.pnpm/is-glob@4.0.3/node_modules/is-glob/index.js', 'is-extglob', 138, 7],
];
const observations = controls.map(([project, path, packageName, line, column]) => {
  const text = read('node_modules/' + path);
  const files = { 'sample.js': text };
  function matched(s: { packageName: string; state: string; line: number; column: number }) {
    return (
      s.packageName === packageName &&
      s.state === 'STATIC_CALL_OBSERVED' &&
      s.line === line &&
      s.column === column
    );
  }
  return {
    project,
    path,
    packageName,
    line,
    column,
    sha256: hash(text),
    C: analyzeFiles(files).entries.some(matched),
    D: analyzeUsage(files).sites.some(matched),
  };
});
record('sources', { observations });

for (const row of independent.rows) strictEqual(row.equal, true);
for (const change of independent.evolution)
  deepStrictEqual(change.actual, change.expected, change.name);
record('independent', independent);
