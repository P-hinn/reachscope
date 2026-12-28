import { deepStrictEqual, strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { analyzeUsage, Session } from '../packages/core/dist/v2/index.js';
import { z, type Entry } from '../packages/shared/dist/index.js';

const positive = z.int().positive();
const point = z.strictObject({
  line: positive,
  column: positive,
  packageName: z.string().min(1),
  symbol: z.string().min(1),
  expected: z.boolean(),
});
const file = z.strictObject({
  project: z.string().regex(/^[a-z0-9-]+@\d+\.\d+\.\d+$/),
  path: z.string().regex(/^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.[jt]s$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  points: z.array(point).min(1),
});
const hash = (raw: Buffer) => createHash('sha256').update(raw).digest('hex');
const holdout = process.argv.includes('--holdout');
const raw = readFileSync(
  'research/benchmarks/v3/' + (holdout ? 'holdout' : 'source-points') + '.json',
);
const samples = z
  .array(file)
  .min(1)
  .parse(JSON.parse(raw.toString('utf8')));
if (holdout) {
  const first = z
    .array(file)
    .parse(JSON.parse(readFileSync('research/benchmarks/v3/source-points.json', 'utf8')));
  const seen = new Set(first.map((row) => row.project.split('@')[0]));
  for (const sample of samples)
    strictEqual(
      seen.has(sample.project.split('@')[0]),
      false,
      'Source project overlap: ' + sample.project,
    );
}
const unique = new Set<string>();
const observations = samples.flatMap(({ project, path, sha256, points }) => {
  const name = project.slice(0, project.lastIndexOf('@'));
  const original = readFileSync(join('node_modules/.pnpm', project, 'node_modules', name, path));
  strictEqual(hash(original), sha256, 'Unexpected input bytes for ' + project + '/' + path);
  const files = { [path]: original.toString('utf8'), 'support.ts': 'export const ready = true;' };
  const session = new Session();
  session.update({ ...files, [path]: 'export {}' });
  const c = analyzeFiles(files);
  const d = analyzeUsage(files);
  const e = session.update(files).report;
  deepStrictEqual(d, e, 'Incremental result differs for ' + project + '/' + path);
  return points.map((target) => {
    const { line, column, packageName, symbol } = target;
    const id = project + '/' + path + ':' + line + ':' + column;
    strictEqual(unique.has(id), false, 'Duplicate source point ' + id);
    unique.add(id);
    function classify(
      sites: Pick<Entry, 'file' | 'line' | 'column' | 'symbol' | 'packageName' | 'state'>[],
    ) {
      const here = sites.filter((s) => s.file === path && s.line === line && s.column === column);
      const match = here.filter((s) => s.packageName === packageName && s.symbol === symbol);
      if (match.some((s) => s.state === 'STATIC_CALL_OBSERVED')) return 'CALL';
      if (match.some((s) => s.state === 'REFERENCED' || s.state === 'IMPORTED')) return 'NON_CALL';
      if (here.some((s) => s.state === 'UNKNOWN')) return 'UNKNOWN';
      return 'NOT_OBSERVED';
    }
    return {
      project,
      path,
      ...target,
      C: classify(c.entries),
      D: classify(d.sites),
      E: classify(e.sites),
    };
  });
});
function score(method: 'C' | 'D' | 'E') {
  const positives = observations.filter((r) => r.expected);
  const negatives = observations.filter((r) => !r.expected);
  const tp = positives.filter((r) => r[method] === 'CALL').length;
  const fp = negatives.filter((r) => r[method] === 'CALL').length;
  const confirmedNegative = negatives.filter((r) => r[method] === 'NON_CALL').length;
  return {
    tp,
    fp,
    fn: positives.length - tp,
    confirmedNegative,
    unresolvedNegative: negatives.length - fp - confirmedNegative,
    unknown: observations.filter((r) => r[method] === 'UNKNOWN').length,
    missing: observations.filter((r) => r[method] === 'NOT_OBSERVED').length,
  };
}
const result = {
  sha256: hash(raw),
  projects: new Set(samples.map((s) => s.project)).size,
  files: samples.length,
  points: observations.length,
  scores: { C: score('C'), D: score('D'), E: score('E') },
  observations,
};
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
