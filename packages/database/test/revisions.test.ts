import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { it, expect, afterEach, vi } from 'vitest';
import { importOsv, importRecords } from '@reachscope/advisory-importer';
import { AdvisoryDatabase, buildDatabase, databaseVersion, statistics } from '../src/index.js';
import { migrate } from '../src/migrations.js';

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
it('matches in-memory statistics with verified stored digests across ties and missing dates', () => {
  using db = new AdvisoryDatabase();
  expect(db.stats()).toEqual(statistics([]));
  db.import([
    record(),
    record('DEMO-1', '2025-01-02T00:00:00Z', 'newer'),
    record('DEMO-1', '2025-01-02T01:00:00+01:00', 'tie'),
    ...importOsv({ id: 'DEMO-2' }),
    record('DEMO-3'),
  ]);
  expect(statistics(db.history().toReversed())).toEqual(db.validate());
  expect(db.stats()).toMatchObject({
    revisions: 5,
    records: 4,
    conflictingIdentities: 1,
    unassigned: 1,
  });
});
it.each(['reachscope', 'foreign'])(
  'checks the %s schema again after acquiring the write lock',
  (creator) => {
    const { one } = paths();
    using db = new DatabaseSync(one);
    const exec = db.exec.bind(db);
    let interleaved = false;
    vi.spyOn(db, 'exec').mockImplementation((sql) => {
      if (!interleaved && sql === 'BEGIN IMMEDIATE') {
        interleaved = true;
        if (creator === 'reachscope') {
          using concurrent = new AdvisoryDatabase(one);
          concurrent.import([record()]);
        } else {
          using concurrent = new DatabaseSync(one);
          concurrent.exec('CREATE TABLE other(id INTEGER)');
        }
      }
      return exec(sql);
    });
    if (creator === 'reachscope') {
      migrate(db, false);
      expect(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n).toBe(1);
      expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(databaseVersion);
    } else {
      expect(() => migrate(db, false)).toThrow('Expected a ReachScope database');
      expect(db.prepare('PRAGMA application_id').get()?.application_id).toBe(0);
      expect(db.prepare('SELECT name FROM sqlite_schema').all()).toEqual([{ name: 'other' }]);
    }
    expect(interleaved).toBe(true);
    expect(db.isTransaction).toBe(false);
  },
);
it('allows a current database to open while another connection has a reserved write lock', () => {
  const { one } = paths();
  buildDatabase(one, [record()]);
  using writer = new DatabaseSync(one);
  writer.exec('BEGIN IMMEDIATE');
  using reader = new AdvisoryDatabase(one);
  expect(reader.validate().records).toBe(1);
  writer.exec('ROLLBACK');
});
it('serializes competing initialization and preserves every independent batch', async () => {
  const dir = dirname(paths().one);
  const count = 6;
  const arrivals = new Int32Array(new SharedArrayBuffer(25 * Int32Array.BYTES_PER_ELEMENT));
  const workers = Array.from(
    { length: count },
    (_, id) =>
      new Worker(new URL('./open-worker.ts', import.meta.url), {
        workerData: { dir, id, count, arrivals },
      }),
  );
  try {
    const exits = await Promise.all(workers.map((worker) => once(worker, 'exit')));
    expect(exits).toEqual(workers.map(() => [0]));
    for (let i = 0; i < arrivals.length; i++) {
      using db = new AdvisoryDatabase(join(dir, i + '.db'), { readOnly: true });
      expect(db.validate()).toMatchObject({ revisions: count, records: count });
      expect(db.history().map((r) => r.advisoryId)).toEqual(workers.map((_, id) => 'TEST-' + id));
    }
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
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

it('rolls back a combined import and statistics request when prior metadata is inconsistent', () => {
  const { one } = paths();
  using db = new AdvisoryDatabase(one);
  db.import([record()]);
  using other = new DatabaseSync(one);
  other.exec("UPDATE revisions SET package='mismatch'");
  expect(() => db.importWithStats([record('DEMO-2')])).toThrow('changed');
  expect(db.history('DEMO-2')).toEqual([]);
});
it('computes identical snapshot statistics for duplicates, conflicts and reordered inputs', () => {
  using a = new AdvisoryDatabase();
  using b = new AdvisoryDatabase();
  const input = [
    record(),
    record('DEMO-2'),
    record('DEMO-2', '2025-01-01T01:00:00+01:00', 'other'),
    record(),
  ];
  const combined = a.importWithStats(input);
  const inserted = b.import(input.toReversed());
  expect(combined).toEqual({ ...inserted, ...b.validate() });
  expect(combined).toEqual({ ...inserted, ...a.stats() });
});

it.each([
  ['9999-12-31T23:59:59.999Z', '9999-12-31T23:59:59-01:00'],
  ['0000-01-01T00:00:00+02:00', '0000-01-01T00:00:00+01:00'],
  ['1969-12-31T23:59:59.999999Z', '1970-01-01T00:00:00Z'],
  ['2026-03-29T01:59:59.999999+01:00', '2026-03-29T03:00:00+02:00'],
])('compares precise instants across UTC boundaries from %s to %s', (earlier, later) => {
  using db = new AdvisoryDatabase();
  const newer = record('EDGE-1', later, 'latest');
  db.import([newer, record('EDGE-1', earlier, 'prior')]);
  expect(db.current(['demo'])).toEqual([newer]);
  expect(db.packageSnapshot(['demo'])).toEqual({ total: 1, records: [newer] });
  expect(db.stats().records).toBe(1);
});
