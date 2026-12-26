import { readFileSync, readdirSync } from 'node:fs';
import { expect, it, vi, afterEach } from 'vitest';
import { advisorySchema, UNKNOWN } from '@reachscope/shared';
import { fetchOsv, importOsv, importRecords } from '../src/index.js';

const base = {
  id: 'TEST-01',
  aliases: ['CVE-2000-9999', 'GHSA-abcd-efgh-1234'],
  summary: 'Text mentions demo(), do not extract it.',
};
const pkg = { name: '@lab/demo', ecosystem: 'npm' };
const npm = {
  package: pkg,
  ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.0.0' }] }],
};
function first(value: unknown) {
  const [record] = importOsv(value);
  if (!record) throw new Error('Expected npm record');
  return record;
}

it('keeps individual affected blocks, originals and exact JSON pointers', () => {
  const record = first({
    ...base,
    affected: [
      { package: { name: 'else', ecosystem: 'Go' } },
      npm,
      { package: pkg, versions: ['2.0.0'], ecosystem_specific: { functions: ['format'] } },
    ],
  });
  expect(record.packageName).toBe('@lab/demo');
  expect(record.quality).toBe('PARTIAL');
  expect(record.provenance['/affected/1/functions/0']?.path).toBe(
    '/affected/2/ecosystem_specific/functions/0',
  );
  expect(record.provenance['/fixedVersions/0']?.path).toBe('/affected/1/ranges/0/events/1/fixed');
  expect(record.provenance['/cveIds/0']?.path).toBe('/aliases/0');
  expect(record.affected[0]?.functions).toBe(UNKNOWN);
  expect(record.license).toBe(UNKNOWN);
  expect(record.provenance['/license']?.method).toBe('MISSING');
  expect(importRecords([record])).toEqual([record]);
  delete record.provenance['/license'];
  expect(() => advisorySchema.parse(record)).toThrow('Missing field provenance');
});
it('marks a conflict without guessing a winner or mining prose', () => {
  const record = first({
    ...base,
    affected: [
      { ...npm, ecosystem_specific: { functions: ['a'] }, database_specific: { functions: ['b'] } },
    ],
  });
  expect(record.verification).toBe('CONFLICT');
  expect(record.affected[0]?.functions).toEqual(['a', 'b']);
  expect(
    first({ ...base, affected: [{ ...npm, ecosystem_specific: { functions: [{ name: 'a' }] } }] })
      .affected[0]?.functions,
  ).toBe(UNKNOWN);
});
it('retains unassigned entries, filters explicit other ecosystems and never treats git hashes as npm versions', () => {
  expect(first(base).packageName).toBe(UNKNOWN);
  expect(importOsv({ ...base, affected: [{ package: { name: 'x', ecosystem: 'Go' } }] })).toEqual(
    [],
  );
  const record = first({
    ...base,
    affected: [
      {
        package: pkg,
        ranges: [
          {
            type: 'GIT',
            repo: 'https://example.org/repo',
            events: [{ introduced: '0' }, { fixed: 'rev' }],
          },
        ],
      },
    ],
  });
  expect(record.fixedVersions).toBe('UNKNOWN');
});
it('rejects invalid dates, invalid events and unsupported versions', () => {
  expect(() => importOsv({ ...base, published: 'soon' })).toThrow();
  expect(() =>
    importOsv({
      ...base,
      affected: [{ package: pkg, ranges: [{ type: 'SEMVER', events: [{ fixed: '2' }] }] }],
    }),
  ).toThrow('Missing introduced');
  expect(() => importRecords([{ schemaVersion: 2 }])).toThrow();
});
it('rebuilds the attributed snapshot from unchanged OSV projections', () => {
  const dir = new URL('../../../data/fixtures/osv/', import.meta.url);
  const records = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) =>
      importOsv(JSON.parse(readFileSync(new URL(name, dir), 'utf8')), {
        source: 'https://api.osv.dev/v1/vulns/' + name.slice(0, -5),
        license: 'CC-BY-4.0',
        attribution:
          'GitHub Advisory Database contributors via OSV.dev. Normalized by ReachScope. https://github.com/github/advisory-database · https://creativecommons.org/licenses/by/4.0/',
      }),
    );
  const snapshot = JSON.parse(
    readFileSync(new URL('../../../data/advisories/v1.json', import.meta.url), 'utf8'),
  );
  expect(records).toEqual(snapshot);
  expect(records.every((r) => r.quality === 'NO_FUNCTIONS')).toBe(true);
});
afterEach(() => vi.unstubAllGlobals());
it('uses only the OSV ID at a fixed origin and checks the response identity', async () => {
  const stub = vi
    .fn()
    .mockResolvedValueOnce(Response.json(base))
    .mockResolvedValueOnce(Response.json({ id: 'OTHER' }));
  vi.stubGlobal('fetch', stub);
  await expect(fetchOsv('../a')).rejects.toThrow();
  expect(stub).not.toHaveBeenCalled();
  await expect(fetchOsv('TEST-01')).resolves.toHaveLength(1);
  expect(stub.mock.calls[0]?.[0]).toBe('https://api.osv.dev/v1/vulns/TEST-01');
  await expect(fetchOsv('TEST-01')).rejects.toThrow('unexpected identifier');
});
it('preserves partially identified packages without assuming an npm ecosystem', () => {
  const values = importOsv({
    id: 'TEST-71',
    affected: [
      { package: { ecosystem: 'npm' }, versions: ['1.0.0'] },
      { package: { name: 'other' }, versions: ['2.0.0'] },
      { package: { ecosystem: 'RubyGems' } },
      { package: { ecosystem: 'npm', name: 'paper' } },
    ],
  });
  expect(values.map((v) => v.packageName)).toEqual([UNKNOWN, 'paper']);
  expect(values[0]?.affected.map((part) => part.versions)).toEqual([['1.0.0'], ['2.0.0']]);
  expect(values[0]?.provenance['/packageName']?.method).toBe('MISSING');
  expect(values[1]?.provenance['/packageName']?.path).toBe('/affected/3/package/name');
  const unclassified = first({ id: 'TEST-72', affected: [{ package: { name: 'paper' } }] });
  expect(unclassified.packageName).toBe(UNKNOWN);
  expect(unclassified.provenance['/packageName']?.path).toBe('/affected/0/package/ecosystem');
});
