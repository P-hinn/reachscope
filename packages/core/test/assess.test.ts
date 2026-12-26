import { importOsv } from '@reachscope/advisory-importer';
import { expect, it } from 'vitest';
import { type Affected, advisorySchema } from '@reachscope/shared';
import { readFileSync } from 'node:fs';
import { analyzeFiles, assess, compareRange } from '../src/index.js';

const sample = advisorySchema.parse(
  JSON.parse(readFileSync(new URL('../../../data/advisories/v1.json', import.meta.url), 'utf8'))[0],
);
const affected: Affected[] = [
  {
    functions: 'UNKNOWN',
    versions: 'UNKNOWN',
    ranges: [
      {
        type: 'SEMVER',
        repo: 'UNKNOWN',
        events: [
          { introduced: '0' },
          { fixed: '1.0.0' },
          { introduced: '2.0.0' },
          { last_affected: '2.1.0' },
        ],
      },
    ],
  },
];
it.each([
  ['^0.5.0', 'OVERLAP'],
  ['1.0.0', 'DISJOINT'],
  ['1.x', 'DISJOINT'],
  ['2.1.0', 'OVERLAP'],
  ['2.1.1', 'DISJOINT'],
  ['2.0.0-beta.1', 'UNKNOWN'],
  ['workspace:*', 'UNKNOWN'],
  ['npm:hello@~2.0', 'OVERLAP'],
  ['1 || 2', 'OVERLAP'],
])('compares the declared range %s with explicit intervals', (version, expected) => {
  expect(compareRange(version, affected)).toBe(expected);
});
it('marks unsupported intervals as unknown and respects exact versions', () => {
  expect(
    compareRange('1.0.0', [
      {
        functions: 'UNKNOWN',
        versions: 'UNKNOWN',
        ranges: [{ type: 'GIT', repo: 'url', events: [{ introduced: '0' }] }],
      },
    ]),
  ).toBe('UNKNOWN');
  expect(
    compareRange('1.0.0', [{ functions: 'UNKNOWN', versions: ['1.0.0'], ranges: 'UNKNOWN' }]),
  ).toBe('OVERLAP');
});
it('preserves disjoint and conflicting matches with missing metadata', () => {
  const inventory = analyzeFiles({
    'package.json': JSON.stringify({ dependencies: { [sample.packageName]: '99.0.0' } }),
  });
  const report = assess(inventory, [sample, { ...sample, summary: 'other' }]);
  expect(report.advisories).toHaveLength(2);
  expect(report.advisories[0]).toMatchObject({
    conflict: true,
    functionEvidence: 'UNKNOWN',
    declarations: [{ comparison: 'DISJOINT' }],
  });
});
it('retains uncertainty for unresolved packages and for tied advisory variants', () => {
  const [item] = importOsv({
    id: 'TEST-123',
    affected: [
      { package: { name: 'ink', ecosystem: 'npm' }, ecosystem_specific: { functions: ['draw'] } },
    ],
  });
  if (!item) throw new Error('Missing fixture');
  const declared = {
    'package.json': JSON.stringify({ dependencies: { [item.packageName]: '1.0.0' } }),
  };
  const dynamic = analyzeFiles({
    ...declared,
    'main.ts': 'const lib = await import(name); lib.draw()',
  });
  const unknown = assess(dynamic, [item]);
  expect(unknown.advisories[0]?.functionEvidence).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN' }),
  );
  const tied = assess(analyzeFiles(declared), [item, { ...item, summary: 'Alternate source' }]);
  for (const match of tied.advisories) {
    expect(match.conflict).toBe(true);
    expect(match.functionEvidence).toContainEqual(expect.objectContaining({ state: 'UNKNOWN' }));
  }
});
