import { strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { compareApi } from '../packages/core/dist/v2/index.js';
import { z } from '../packages/shared/dist/index.js';

const named = process.argv.includes('--local-types');
const raw = readFileSync(
  'research/benchmarks/v3/' + (named ? 'local-types' : 'surfaces') + '.json',
);
const samples = z
  .array(
    z.strictObject({
      id: z.string().regex(/^(?:API|TYPE)-\d+$/),
      group: z.string(),
      before: z.string(),
      after: z.string(),
      expected: z.array(z.string()),
    }),
  )
  .min(1)
  .parse(JSON.parse(raw.toString('utf8')));
strictEqual(samples.length, new Set(samples.map((row) => row.id)).size);
const rows = samples.map(({ id, group, before, after, expected }) => {
  const actual = compareApi(before, after, { valueExports: true })
    .map((change) => (named ? change.symbol + ':' + change.code : change.code))
    .sort();
  const exact = JSON.stringify(expected) === JSON.stringify(actual);
  return { id, group, expected, actual, exact };
});
process.stdout.write(
  JSON.stringify(
    {
      inputSha256: createHash('sha256').update(raw).digest('hex'),
      count: rows.length,
      exact: rows.filter((r) => r.exact).length,
      rows,
    },
    null,
    2,
  ) + '\n',
);
