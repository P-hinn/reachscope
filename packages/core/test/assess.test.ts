import semver from 'semver';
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

it('requires a common stable release for a declaration and a bounded interval', () => {
  const block: Affected = {
    functions: 'UNKNOWN',
    versions: 'UNKNOWN',
    ranges: [
      { type: 'SEMVER', repo: 'UNKNOWN', events: [{ introduced: '1.0.0' }, { fixed: '1.0.1' }] },
    ],
  };
  expect(compareRange('>1.0.0 <=1.0.1', [block])).toBe('DISJOINT');
  expect(compareRange('>1.0.0 <1.0.1', [block])).toBe('DISJOINT');
  expect(compareRange('2.x || 1.0.0', [block])).toBe('OVERLAP');
  expect(compareRange('1.0.0', [])).toBe('UNKNOWN');
});

it.each(['0.0.0', '1.2.3'])('leaves empty affected intervals at %s inconclusive', (v) => {
  expect(
    compareRange('*', [
      {
        functions: 'UNKNOWN',
        versions: 'UNKNOWN',
        ranges: [
          {
            type: 'SEMVER',
            repo: 'UNKNOWN',
            events: [{ introduced: v === '0.0.0' ? '0' : v }, { fixed: v }],
          },
        ],
      },
    ]),
  ).toBe('UNKNOWN');
});

it('agrees with enumeration of all stable patch releases for 10,496 bounded comparisons', () => {
  const versions = Array.from({ length: 8 }, (_, i) => '1.0.' + i);
  const tests = [
    ...versions,
    '*',
    '^1.0.0',
    '~1.0',
    '1.0.0 || 1.0.7',
    '<1.0.2 || >=1.0.6',
    '1.x',
    '1 - 2',
    '<1.0.3 || 1.0.5 - 1.0.6',
    '2.x || 1.0.5',
    '1.0.0 || >=1.0.2 <1.0.4',
    '<1.0.5 >1.0.0',
    '>=1.0.4 || ~2.0.0',
  ];
  for (const a of versions)
    for (const b of versions)
      if (a <= b)
        for (const lower of ['>', '>='])
          for (const upper of ['<', '<=']) tests.push(lower + a + ' ' + upper + b);
  const declarations = tests.map((range) => ({
    range,
    matches: versions.map((v) => semver.satisfies(v, range)),
  }));
  const mismatches: string[] = [];
  let comparisons = 0;
  for (const [i, first] of versions.entries())
    for (const [j, last] of versions.entries())
      for (const inclusive of [false, true]) {
        if (i > j || (!inclusive && i === j)) continue;
        const evidence: Affected[] = [
          {
            functions: 'UNKNOWN',
            versions: 'UNKNOWN',
            ranges: [
              {
                type: 'SEMVER',
                repo: 'UNKNOWN',
                events: [
                  { introduced: first },
                  inclusive ? { last_affected: last } : { fixed: last },
                ],
              },
            ],
          },
        ];
        for (const { range, matches } of declarations) {
          // The entire stable domain inside each OSV interval is a slice of this array.
          const expected = matches.slice(i, j + Number(inclusive)).some(Boolean)
            ? 'OVERLAP'
            : 'DISJOINT';
          if (compareRange(range, evidence) !== expected)
            mismatches.push(
              range + ' / ' + first + '..' + last + (inclusive ? ' inclusive' : ' exclusive'),
            );
          comparisons++;
        }
      }
  expect(comparisons).toBe(10496);
  expect(mismatches.slice(0, 5), mismatches.length + ' mismatches').toEqual([]);
});

it('indexes exact package and symbol evidence once without leaking state across records or affected blocks', () => {
  const inventory = analyzeFiles({
    'app.ts': "import {draw as d,other} from 'ink';const ref=d;d();other();",
    'barrel.ts': "export {draw} from 'ink'",
    'use.ts': "import type {Shape} from 'ink';type S=Shape;",
    'elsewhere.ts': "import {draw} from 'paper';draw();",
  });
  const records = ['FIX-1', 'FIX-2'].flatMap((id) =>
    importOsv({
      id,
      affected: [
        {
          package: { name: 'ink', ecosystem: 'npm' },
          ecosystem_specific: { functions: ['draw', 'Shape'] },
        },
        {
          package: { name: 'ink', ecosystem: 'npm' },
          ecosystem_specific: { functions: ['draw', 'drawMore'] },
        },
      ],
    }),
  );
  const output = assess(inventory, records);
  expect(output.advisories).toHaveLength(2);
  for (const entry of output.advisories) {
    const locations = [
      { file: 'app.ts', line: 1, column: 47 },
      { file: 'app.ts', line: 1, column: 49 },
    ];
    expect(entry.functionEvidence).toEqual([
      { block: 0, symbol: 'draw', state: 'STATIC_CALL_OBSERVED', locations },
      { block: 0, symbol: 'Shape', state: 'NOT_OBSERVED', locations: [] },
      { block: 1, symbol: 'draw', state: 'STATIC_CALL_OBSERVED', locations },
      { block: 1, symbol: 'drawMore', state: 'NOT_OBSERVED', locations: [] },
    ]);
  }
});
