import { strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, z } from '../packages/shared/dist/index.js';

export const hash = (raw: string) => createHash('sha256').update(raw).digest('hex');
export const read = (path: string) => readFileSync(path, 'utf8');
export const json = (path: string): unknown => JSON.parse(read(path));
export const outputDir = 'artifacts/research/results/v3.1';

export function methodDigest(scripts: string[], extra: string[] = []) {
  const sources = [
    'core',
    'typescript-analyzer',
    'vue-analyzer',
    'shared',
    'benchmark',
    ...extra,
  ].flatMap((packageName) => {
    const dir = 'packages/' + packageName + '/src/';
    return readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts'))
      .map((name) => dir + name.replaceAll('\\', '/'));
  });
  const files = [
    ...sources,
    ...['research-tools', 'reference', ...scripts].map((name) => 'scripts/' + name + '.ts'),
    'research/benchmarks/reference/manifest.json',
    'pnpm-lock.yaml',
    'tsconfig.base.json',
  ];
  return hash(canonicalJson(files.sort().map((p) => [p, hash(read(p))])));
}

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const comparison = z.strictObject({
  revision: z.literal('3.1'),
  files: z.record(
    z.string().regex(/^[a-z-]+$/),
    z.strictObject({
      original: digest,
      method: digest,
      sha256: digest,
    }),
  ),
});

export function recorder(method: string, verify: boolean) {
  const manifest = verify
    ? comparison.parse(json('research/results/v3.1/deterministic.json'))
    : undefined;
  if (!verify) mkdirSync(outputDir, { recursive: true });
  return (name: string, value: object) => {
    const data = JSON.stringify({ schemaVersion: 3, method, ...value }, null, 2) + '\n';
    if (manifest) {
      // Revision 3.1 preserves all 3.0 predictions. Pin both complete files
      // and compare their payloads without duplicating the archived rows.
      const expected = manifest.files[name];
      if (!expected) throw new Error('Missing archived result: ' + name);
      const original = read(join('research/results/v3', name + '.json'));
      strictEqual(hash(original), expected.original, name + ' changed in v3');
      strictEqual(method, expected.method, name + ' method changed');
      strictEqual(hash(data), expected.sha256, name + ' changed in v3.1');
      const prior = z
        .looseObject({ schemaVersion: z.literal(3), method: digest })
        .parse(JSON.parse(original));
      const restored = JSON.stringify({ ...prior, method }, null, 2) + '\n';
      strictEqual(hash(restored), expected.sha256, name + ' predictions differ between revisions');
    } else writeFileSync(join(outputDir, name + '.json'), data);
    console.log(name, hash(data));
  };
}
