import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { it, expect, afterEach } from 'vitest';
import { importOsv, importRecords } from '@reachscope/advisory-importer';
import { AdvisoryDatabase, buildDatabase, databaseVersion } from '../src/index.js';

const directories: string[] = [];
function paths() {
  const dir = mkdtempSync(join(tmpdir(), 'reachscope-db-'));
  directories.push(dir);
  return { one: join(dir, 'a.db'), two: join(dir, 'b.db') };
}
afterEach(() => {
  for (const root of directories.splice(0)) rmSync(root, { recursive: true, force: true });
});
function record(id = 'DEMO-1', modified = '2025-01-01T00:00:00Z', summary = 'A') {
  const [item] = importOsv({
    id,
    modified,
    summary,
    affected: [{ package: { name: 'demo', ecosystem: 'npm' } }],
  });
  if (!item) throw new Error('Expected a fixture');
  return item;
}

it('deduplicates, detects ties, retains stale history and supports indexed lookup', () => {
  using db = new AdvisoryDatabase();
  const a = record(),
    b = record('DEMO-1', '2025-01-01T00:00:00.000001Z', 'B');
  expect(db.import([b, a, a])).toEqual({ inserted: 2, duplicates: 1 });
  expect(db.import([b])).toEqual({ inserted: 0, duplicates: 1 });
  expect(db.current(['else'])).toEqual([]);
  expect(db.current(['demo'])).toEqual([b]);
  db.import([record('DEMO-1', '2025-01-01T01:00:00.000001+01:00', 'C')]);
  expect(db.history('DEMO-1')).toHaveLength(3);
  expect(db.validate()).toMatchObject({
    revisions: 3,
    records: 2,
    conflictingIdentities: 1,
    unknownLicense: 2,
    functionCoverage: 0,
  });
});
it('retains unknown timestamps separately', () => {
  using db = new AdvisoryDatabase();
  db.import([
    record(),
    ...importOsv({ id: 'DEMO-1', affected: [{ package: { name: 'demo', ecosystem: 'npm' } }] }),
  ]);
  expect(db.current()).toHaveLength(2);
});
it('validates batches before inserting and rolls back a failed write', () => {
  const { one } = paths();
  using db = new AdvisoryDatabase(one);
  expect(() => db.import([record(), { id: 'bad' }])).toThrow();
  expect(db.stats().records).toBe(0);
  using connection = new DatabaseSync(one);
  connection.exec(
    "CREATE TRIGGER fail_second BEFORE INSERT ON revisions WHEN (SELECT count(*) FROM revisions) > 0 BEGIN SELECT RAISE(ABORT, 'forced failure'); END;",
  );
  expect(() => db.import([record(), record('DEMO-2')])).toThrow('forced failure');
  expect(db.history()).toEqual([]);
});
it('rebuilds the same bytes from reversed, repeated and exported input', () => {
  const { one, two } = paths();
  const input = importRecords(
    JSON.parse(readFileSync(new URL('../../../data/advisories/v1.json', import.meta.url), 'utf8')),
  );
  const a = buildDatabase(one, input);
  using db = new AdvisoryDatabase(one, { readOnly: true });
  const records = importRecords(JSON.parse(db.export()));
  const b = buildDatabase(two, [...records.reverse(), ...input]);
  expect(a).toEqual(b);
  expect(readFileSync(one).equals(readFileSync(two))).toBe(true);
  expect(() => db.import([record()])).toThrow();
  expect(() => buildDatabase(two, [])).toThrow();
});
it('migrates old files, rejects foreign databases and detects tampered rows', () => {
  const { one, two } = paths();
  buildDatabase(one, [record()]);
  const raw = new DatabaseSync(one);
  raw.exec('DROP INDEX by_id; DROP INDEX by_package; PRAGMA user_version=1');
  raw.close();
  expect(() => new AdvisoryDatabase(one, { readOnly: true })).toThrow('migrate');
  using db = new AdvisoryDatabase(one);
  expect(db.validate().databaseVersion).toBe(databaseVersion);
  using external = new DatabaseSync(one);
  external.exec("UPDATE revisions SET package='mismatch'");
  expect(() => db.validate()).toThrow('changed');
  const foreign = new DatabaseSync(two);
  foreign.exec('CREATE TABLE other(x INTEGER)');
  foreign.close();
  expect(() => new AdvisoryDatabase(two)).toThrow('Expected a ReachScope database');
});
it('recognizes equal instants regardless of redundant fractional precision', () => {
  using db = new AdvisoryDatabase();
  db.import([
    record('DEMO-1', '2025-01-01T00:00:00.1Z', 'A'),
    record('DEMO-1', '2025-01-01T01:00:00.100000000000+01:00', 'B'),
  ]);
  expect(db.current()).toHaveLength(2);
  expect(db.validate().conflictingIdentities).toBe(1);
});

it('selects current package records and every unassigned row in one read-only snapshot', () => {
  const { one } = paths();
  const records = [
    record('B-1', '2024-01-01T00:00:00Z', 'stale'),
    record('B-1', '2025-01-01T00:00:00Z', 'latest'),
    record('B-1', '2025-01-01T01:00:00+01:00', 'equal source time'),
    ...importOsv({ id: 'B-1', affected: [{ package: { name: 'demo', ecosystem: 'npm' } }] }),
    ...importOsv({ id: 'A-1', affected: [{ package: { name: 'elsewhere', ecosystem: 'npm' } }] }),
    ...importOsv({ id: 'C-1', affected: [{ package: { name: 'ink', ecosystem: 'npm' } }] }),
    ...importOsv({ id: 'MISSING-1' }),
  ];
  buildDatabase(one, records);
  using db = new AdvisoryDatabase(one, { readOnly: true });
  const all = db.current();
  expect(all).toHaveLength(6);
  for (const names of [[], ['demo', 'ink', 'demo'], ['elsewhere'], ['missing'], ['UNKNOWN']]) {
    expect(db.packageSnapshot(names)).toEqual({
      total: all.length,
      records: all.filter(
        (item) => item.packageName === 'UNKNOWN' || names.includes(item.packageName),
      ),
    });
  }
});
