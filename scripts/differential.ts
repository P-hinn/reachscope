import { deepStrictEqual, strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { z } from '../packages/shared/dist/index.js';
import { withReference } from './reference.ts';
import { recorder, methodDigest, json } from './research-tools.ts';

const record = recorder(
  methodDigest(['differential', 'edit-trial', 'source-points', 'surface-trial', 'consumer-trial']),
  process.argv.includes('--verify'),
);
const extended = process.argv.includes('--extended');
const surfaces = z.looseObject({
  count: z.int().positive(),
  exact: z.int().nonnegative(),
  inputSha256: z.string(),
});
const consumers = z.looseObject({
  inputSha256: z.string().length(64),
  compiler: z.string(),
  count: z.int().positive(),
  initialErrors: z.int().nonnegative(),
  unexpected: z.int().nonnegative(),
  errors: z.int().nonnegative(),
  flaggedErrors: z.int().nonnegative(),
  flaggedClean: z.int().nonnegative(),
  rows: z.array(
    z.object({
      id: z.string(),
      initial: z.array(z.unknown()),
      actual: z.string(),
      diagnosticsAfter: z.array(z.unknown()),
      tasks: z.array(z.unknown()),
    }),
  ),
});
const edits = z.looseObject({
  steps: z.int().positive(),
  equal: z.int().nonnegative(),
  inputSha256: z.string(),
});
function trial(
  script: 'edit-trial' | 'source-points' | 'surface-trial' | 'consumer-trial',
  cwd: string,
  options: string[] = [],
): unknown {
  const text = execFileSync(process.execPath, ['scripts/' + script + '.ts', ...options], {
    cwd,
    encoding: 'utf8',
  });
  return JSON.parse(text);
}
if (extended) {
  const current = edits.parse(trial('edit-trial', process.cwd(), ['--extended']));
  strictEqual(current.equal, current.steps);
  record('extended', { current });
} else {
  const { reference, originalSurfaces, previousTypes, previousHoldout, previousConsumers } =
    withReference((cwd) => {
      for (const path of [
        'scripts/edit-trial.ts',
        'scripts/source-points.ts',
        'scripts/surface-trial.ts',
        'scripts/consumer-trial.ts',
        'research/benchmarks/v3/consumers.json',
        'research/benchmarks/v3/surfaces.json',
        'research/benchmarks/v3/local-types.json',
        'research/benchmarks/v3/holdout.json',
        'research/benchmarks/v3/source-points.json',
      ])
        cpSync(path, join(cwd, path));
      const points = trial('source-points', cwd);
      deepStrictEqual(points, json('research/results/v3/initial-source-points.json'));
      return {
        reference: edits.parse(trial('edit-trial', cwd)),
        previousHoldout: trial('source-points', cwd, ['--holdout']),
        originalSurfaces: surfaces.parse(trial('surface-trial', cwd)),
        previousConsumers: trial('consumer-trial', cwd),
        previousTypes: surfaces.parse(trial('surface-trial', cwd, ['--local-types'])),
      };
    });
  const current = edits.parse(trial('edit-trial', process.cwd()));
  strictEqual(reference.inputSha256, current.inputSha256);
  strictEqual(reference.steps, current.steps);
  strictEqual(current.equal, current.steps);
  record('edits', { reference, current });
  const result = surfaces.parse(trial('surface-trial', process.cwd()));
  strictEqual(originalSurfaces.inputSha256, result.inputSha256);
  strictEqual(result.count, result.exact);
  record('surfaces', { reference: originalSurfaces, current: result });
  const currentTypes = surfaces.parse(trial('surface-trial', process.cwd(), ['--local-types']));
  strictEqual(previousTypes.inputSha256, currentTypes.inputSha256);
  strictEqual(currentTypes.count, currentTypes.exact);
  record('local-types', { reference: previousTypes, current: currentTypes });
  const currentConsumers = trial('consumer-trial', process.cwd());
  const currentCheck = consumers.parse(currentConsumers);
  const checks = (data: typeof currentCheck) =>
    data.rows.map(({ id, initial, actual, diagnosticsAfter }) => ({
      id,
      initial,
      actual,
      diagnosticsAfter,
    }));
  for (const candidate of [previousConsumers, json('research/results/v3/initial-consumers.json')]) {
    const parsed = consumers.parse(candidate);
    strictEqual(parsed.inputSha256, currentCheck.inputSha256);
    strictEqual(parsed.compiler, currentCheck.compiler);
    deepStrictEqual(checks(parsed), checks(currentCheck));
  }
  strictEqual(currentCheck.initialErrors, 0);
  strictEqual(currentCheck.unexpected, 0);
  record('consumers', { reference: previousConsumers, current: currentConsumers });
  const holdout = {
    reference: previousHoldout,
    current: trial('source-points', process.cwd(), ['--holdout']),
  };
  const initial = z
    .object({ reference: z.unknown(), current: z.unknown() })
    .parse(json('research/results/v3/initial-holdout.json'));
  deepStrictEqual(holdout, initial);
  record('holdout', holdout);
  record('source-points', { current: trial('source-points', process.cwd()) });
}
