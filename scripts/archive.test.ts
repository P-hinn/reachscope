import { expect, it } from 'vitest';
import { canonicalJson, z } from '../packages/shared/dist/index.js';
import { hash, json, methodDigest, recorder } from './research-tools.ts';

const dir = 'research/results/v3/';
const revised = 'research/results/v3.1/';
const digest = z.string().regex(/^[a-f0-9]{64}$/);

it('preserves both full-file digests and detects drift in the versioned payload', () => {
  const { files } = z
    .object({
      files: z.record(z.string(), z.object({ method: digest })),
    })
    .parse(json(revised + 'deterministic.json'));
  expect(Object.keys(files)).toHaveLength(16);
  for (const [name, { method }] of Object.entries(files)) {
    const original = z
      .looseObject({ schemaVersion: z.literal(3), method: digest })
      .parse(json(dir + name + '.json'));
    const { schemaVersion, method: old, ...body } = original;
    expect(schemaVersion).toBe(3);
    expect(old).not.toBe(method);
    recorder(method, true)(name, body);
    expect(() => recorder(old, true)(name, body)).toThrow('method changed');
    expect(() => recorder(method, true)(name, { ...body, modified: true })).toThrow(
      'changed in v3.1',
    );
  }
});

it.each(['development', 'regression', 'validation', 'challenge', 'transfer'])(
  'reconstructs every %s prediction in historical order',
  (name) => {
    const row = z.looseObject({ id: z.string(), expected: z.string() });
    const old = z
      .object({ rows: z.array(row) })
      .parse(json('research/results/v2/revised/' + name + '.json'));
    const current = z
      .object({ changed: z.array(row), count: z.int(), rowsSha256: digest })
      .parse(json(dir + name + '.json'));
    const delta = new Map(current.changed.map((r) => [r.id, r]));
    expect(delta.size).toBe(current.changed.length);
    const rows = old.rows.map((r) => {
      const change = delta.get(r.id);
      if (!change) return r;
      delta.delete(r.id);
      expect(change.expected).toBe(r.expected);
      expect(change).not.toEqual(r);
      return change;
    });
    expect(delta.size).toBe(0);
    expect(rows).toHaveLength(current.count);
    expect(hash(canonicalJson(rows))).toBe(current.rowsSha256);
  },
);

it('recovers the exact original bytes of the deterministic intermediate reports', () => {
  const artifact = z.object({ method: digest, sha256: digest });
  const stage = z.object({ files: z.record(z.string().regex(/^[a-z-]+\.json$/), artifact) });
  const { stages } = z
    .object({ stages: z.array(stage).length(2) })
    .parse(json(dir + 'stages.json'));
  expect(stages.map((s) => Object.keys(s.files).length)).toEqual([14, 16]);
  for (const s of stages)
    for (const [file, original] of Object.entries(s.files)) {
      const value = z.record(z.string(), z.unknown()).parse(json(dir + file));
      value.method = original.method;
      expect(hash(JSON.stringify(value, null, 2) + '\n'), file).toBe(original.sha256);
    }
});

const variants = ['reference', 'current'] as const;
const trial = z.object({ round: z.int().positive(), variant: z.enum(variants) });
function median(data: number[]) {
  // All recorded series have an even number of samples.
  expect(data.length % 2).toBe(0);
  const ordered = data.sort((a, b) => a - b);
  const middle = data.length / 2;
  return ((ordered.at(middle - 1) ?? NaN) + (ordered.at(middle) ?? NaN)) / 2;
}

it('keeps the measured outputs comparable after the database migration fix', () => {
  const report = z.object({
    method: digest,
    input: digest,
    results: z.array(z.object({ name: z.string(), output: digest })),
  });
  const first = report.parse(json(dir + 'profiles.json'));
  const second = report.parse(json(dir + 'profiles-after-migration.json'));
  const active = report.parse(json(revised + 'profiles.json'));
  expect(second.method).not.toBe(first.method);
  expect(active.method).not.toBe(second.method);
  expect(active.method).toBe(
    methodDigest(['profile-usage', 'comparison-profile'], ['database', 'advisory-importer']),
  );
  expect(second.input).toBe(first.input);
  expect(second.results).toEqual(first.results);
  expect(active.input).toBe(first.input);
  expect(active.results).toEqual(first.results);
});
it.each([
  dir + 'preflight-profiles',
  dir + 'pre-optimization-profiles',
  dir + 'profiles',
  dir + 'profiles-after-migration',
  revised + 'profiles',
])('checks %s medians from individual rounds', (name) => {
  const observation = z.object({
    elapsedMs: z.number().nonnegative(),
    heapBytes: z.number().positive(),
    rssBytes: z.number().positive(),
  });
  const profile = z
    .object({
      rounds: z.literal(4),
      repetitions: z.literal(5),
      samples: z.array(observation.extend({ ...trial.shape, name: z.string() })),
      results: z.array(
        z.object({
          name: z.string(),
          output: digest,
          reference: observation,
          current: observation,
        }),
      ),
    })
    .parse(json(name + '.json'));
  expect(profile.results).toHaveLength(name === dir + 'preflight-profiles' ? 12 : 14);
  expect(new Set(profile.results.map((r) => r.name)).size).toBe(profile.results.length);
  expect(profile.samples.length).toBe(profile.results.length * 40);
  for (const result of profile.results)
    for (const variant of variants) {
      const rows = profile.samples.filter((s) => s.variant === variant && s.name === result.name);
      for (let i = 1; i <= profile.rounds; i++)
        expect(rows.filter((r) => r.round === i)).toHaveLength(profile.repetitions);
      for (const key of ['elapsedMs', 'heapBytes', 'rssBytes'] as const)
        expect(median(rows.map((r) => r[key]))).toBe(result[variant][key]);
    }
});

it.each([dir, revised])(
  'recalculates isolated memory deltas and checks paired input and output identity in %s',
  (folder) => {
    const observation = z.object({
      maxRssBytes: z.number().positive(),
      heapBefore: z.number(),
      heapAfter: z.number(),
      heapDelta: z.number(),
    });
    const data = z
      .object({
        method: digest,
        rounds: z.literal(6),
        samples: z
          .array(
            observation.extend({
              ...trial.shape,
              scenario: z.string(),
              input: digest,
              output: digest,
            }),
          )
          .length(48),
        results: z
          .array(z.object({ scenario: z.string(), reference: observation, current: observation }))
          .length(4),
      })
      .parse(json(folder + 'memory.json'));
    if (folder === revised) expect(data.method).toBe(methodDigest(['memory-experiment']));
    expect(new Set(data.results.map((r) => r.scenario)).size).toBe(4);
    for (const r of data.results) {
      const group = data.samples.filter((s) => s.scenario === r.scenario);
      expect(new Set(group.map((s) => s.input)).size).toBe(1);
      expect(new Set(group.map((s) => s.output)).size).toBe(1);
      for (const v of variants) {
        const samples = group.filter((s) => s.variant === v);
        expect(samples.map((s) => s.round)).toEqual([1, 2, 3, 4, 5, 6]);
        for (const s of samples) expect(s.heapDelta).toBe(s.heapAfter - s.heapBefore);
        for (const key of ['maxRssBytes', 'heapBefore', 'heapAfter', 'heapDelta'] as const)
          expect(median(samples.map((s) => s[key]))).toBe(r[v][key]);
      }
    }
  },
);
