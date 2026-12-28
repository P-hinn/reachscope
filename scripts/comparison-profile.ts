import { strictEqual, deepStrictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { z } from '../packages/shared/dist/index.js';
import { withReference } from './reference.ts';
import { methodDigest, recorder } from './research-tools.ts';

const sample = z.strictObject({
  name: z.string(),
  elapsedMs: z.number().nonnegative(),
  heapBytes: z.int().positive(),
  rssBytes: z.int().positive(),
  output: z.string().length(64),
});
const batch = z.strictObject({
  input: z.string().length(64),
  warmups: z.int().positive(),
  repetitions: z.int().positive(),
  samples: z.array(sample).min(1),
});
function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  return (
    ((sorted[Math.floor((values.length - 1) / 2)] ?? 0) +
      (sorted[Math.floor(values.length / 2)] ?? 0)) /
    2
  );
}

withReference((cwd) => {
  const script = 'scripts/profile-usage.ts';
  copyFileSync(script, join(cwd, script));
  const variants = ['reference', 'current'] as const;
  const samples: (z.infer<typeof sample> & { variant: string; round: number })[] = [];
  let protocol;
  const rounds = 4;
  for (let round = 1; round <= rounds; round++) {
    for (const variant of round % 2 ? variants : variants.toReversed()) {
      const raw = execFileSync(process.execPath, [script], {
        cwd: variant === 'reference' ? cwd : process.cwd(),
        encoding: 'utf8',
      });
      const { samples: rows, ...metadata } = batch.parse(JSON.parse(raw));
      protocol ??= metadata;
      deepStrictEqual(protocol, metadata);
      for (const row of rows) samples.push({ variant, round, ...row });
      console.log('Profiled', variant, round);
    }
  }
  if (!protocol) throw new Error('Empty profile');
  const results = [...new Set(samples.map((s) => s.name))].map((name) => {
    const group = samples.filter((s) => s.name === name);
    strictEqual(new Set(group.map((s) => s.output)).size, 1, 'Output changed in ' + name);
    const medians = variants.map((variant) => {
      const rows = group.filter((s) => s.variant === variant);
      strictEqual(rows.length, rounds * protocol.repetitions);
      return {
        elapsedMs: median(rows.map((r) => r.elapsedMs)),
        heapBytes: median(rows.map((r) => r.heapBytes)),
        rssBytes: median(rows.map((r) => r.rssBytes)),
      };
    });
    return { name, output: group[0]?.output, reference: medians[0], current: medians[1] };
  });
  const record = recorder(
    methodDigest(['profile-usage', 'comparison-profile'], ['database', 'advisory-importer']),
    false,
  );
  record('profiles', {
    measuredAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model,
    ...protocol,
    rounds,
    results,
    samples: samples.map(({ variant, round, name, elapsedMs, heapBytes, rssBytes }) => ({
      variant,
      round,
      name,
      elapsedMs,
      heapBytes,
      rssBytes,
    })),
  });
  for (const { name, reference, current } of results)
    console.log(name, reference?.elapsedMs.toFixed(2), current?.elapsedMs.toFixed(2), 'ms');
});
