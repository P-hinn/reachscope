import { deepStrictEqual, strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate, synthetic, loadCases, transfer } from '../packages/benchmark/dist/index.js';
import { analyzeUsage } from '../packages/core/dist/v2/index.js';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { canonicalJson, z } from '../packages/shared/dist/index.js';
import { unmark, compareSites } from './locations.ts';

const verify = process.argv.includes('--verify');
const dir = (verify ? 'research' : 'artifacts/research') + '/results/v2/revised';
if (!verify) mkdirSync(dir, { recursive: true });
const hash = (raw: string) => createHash('sha256').update(raw).digest('hex');
const read = (path: string) => readFileSync(path, 'utf8');
const parts = [
  'packages/core/src/v2',
  'packages/typescript-analyzer/src/v2',
  'packages/shared/src/v2',
];
const source = [
  ...parts.flatMap((d) =>
    readdirSync(d)
      .sort()
      .map((f) => d + '/' + f),
  ),
  'packages/benchmark/src/validation.ts',
  'packages/benchmark/src/transfer.ts',
  'scripts/semantic-experiment.ts',
];
const method = hash(canonicalJson(source.map((p) => [p, read(p)])));
function record(name: string, value: object) {
  const data = JSON.stringify({ schemaVersion: 2, method, ...value }, null, 2) + '\n';
  const file = join(dir, name + '.json');
  if (verify) strictEqual(hash(data), hash(read(file)), name + ' differs from archive');
  else writeFileSync(file, data);
  console.log(name, hash(data));
}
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
  record(split, result);
  strictEqual(result.count, result.equal);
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
record('locations', { locations });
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
