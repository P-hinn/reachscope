import { createHash } from 'node:crypto';
import { openSync, closeSync, unlinkSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  advisorySchema,
  canonicalJson,
  compareText,
  z,
  UNKNOWN,
  type Advisory,
} from '@reachscope/shared';
import { migrate, transaction, databaseVersion } from './migrations.js';
export { databaseVersion };

function hashText(text: string) {
  return createHash('sha256').update(text).digest('hex');
}
export function digest(value: unknown): string {
  return hashText(canonicalJson(value));
}

import { currentRecords, currentCount, conflicts } from './snapshot.js';
export * from './snapshot.js';
export function statistics(history: Advisory[]) {
  return summarize(history, history.map(digest).sort(compareText));
}
function summarize(history: Advisory[], sortedDigests: string[]) {
  const records = currentRecords(history);
  const withFunctions = records.filter((r) =>
    r.affected.some((b) => b.functions !== UNKNOWN),
  ).length;
  const count = records.length;
  return {
    databaseVersion,
    revisions: history.length,
    records: count,
    advisories: new Set(records.map((r) => r.advisoryId)).size,
    packages: new Set(records.map((r) => r.packageName).filter((name) => name !== UNKNOWN)).size,
    withFunctions,
    withoutFunctions: count - withFunctions,
    functionCoverage: count ? withFunctions / count : null,
    partial: records.filter((r) => r.quality === 'PARTIAL').length,
    unknownLicense: records.filter((r) => r.license === UNKNOWN).length,
    unassigned: records.filter((r) => r.packageName === UNKNOWN).length,
    withdrawn: records.filter((r) => r.withdrawn !== UNKNOWN).length,
    conflictingIdentities: conflicts(records).size,
    snapshot: digest(sortedDigests),
  };
}
export type Statistics = ReturnType<typeof statistics>;

function decode(row: Record<string, unknown>): Advisory {
  if (typeof row.payload !== 'string') throw new Error('Missing advisory payload');
  const item = advisorySchema.parse(JSON.parse(row.payload));
  if (
    digest(item) !== row.digest ||
    item.advisoryId !== row.advisory_id ||
    item.packageName !== row.package ||
    item.modified !== row.modified
  )
    throw new Error('Stored advisory or index metadata has changed');
  return item;
}

export class AdvisoryDatabase {
  readonly #db: DatabaseSync;
  constructor(path = ':memory:', options: { readOnly?: boolean } = {}) {
    const readOnly = options.readOnly ?? false;
    this.#db = new DatabaseSync(path, { readOnly, allowExtension: false });
    try {
      migrate(this.#db, readOnly);
    } catch (error) {
      this.#db.close();
      throw error;
    }
  }

  /** Inserts are atomic. Exact repeats are no-ops, independent of input order. */
  import(input: readonly unknown[]): { inserted: number; duplicates: number } {
    return this.#batch(input, (result) => result);
  }

  /** Verify and summarize the resulting history before committing the batch. */
  importWithStats(input: readonly unknown[]) {
    return this.#batch(input, (result) => ({ ...result, ...this.stats() }));
  }

  #batch<T>(
    input: readonly unknown[],
    complete: (result: { inserted: number; duplicates: number }) => T,
  ): T {
    const records = input
      .map((item) => {
        const record = advisorySchema.parse(item);
        const payload = canonicalJson(record);
        return { record, payload, key: hashText(payload) };
      })
      .sort((a, b) => compareText(a.key, b.key));
    const insert = this.#db.prepare(
      'INSERT INTO revisions (digest,advisory_id,package,modified,payload) VALUES(?,?,?,?,?) ON CONFLICT(digest) DO NOTHING',
    );
    return transaction(this.#db, () => {
      let inserted = 0;
      for (const { record, key, payload } of records) {
        inserted += Number(
          insert.run(key, record.advisoryId, record.packageName, record.modified, payload).changes,
        );
      }
      return complete({ inserted, duplicates: records.length - inserted });
    });
  }

  history(id?: string): Advisory[] {
    const rows = this.#db.prepare(
      'SELECT * FROM revisions' +
        (id === undefined ? '' : ' WHERE advisory_id = ?') +
        ' ORDER BY advisory_id,package,modified,digest',
    );
    return rows.all(...(id === undefined ? [] : [id])).map(decode);
  }
  current(names?: readonly string[]): Advisory[] {
    if (names === undefined) return currentRecords(this.history());
    const find = this.#db.prepare(
      'SELECT * FROM revisions WHERE package IN (SELECT value FROM json_each(?)) ORDER BY advisory_id,package,modified,digest',
    );
    return currentRecords(find.all(JSON.stringify([...new Set(names)])).map(decode));
  }
  /** Include unattributed records and count the full snapshot without decoding unrelated payloads. */
  packageSnapshot(names: readonly string[]): { total: number; records: Advisory[] } {
    return transaction(
      this.#db,
      () => {
        let total = Number(this.#db.prepare('SELECT count(*) AS n FROM revisions').get()?.n);
        const groups = this.#db.prepare(
          'SELECT json_group_array(modified) AS stamps FROM revisions GROUP BY package,advisory_id HAVING count(*) > 1',
        );
        const timestamps = z.array(z.string());
        for (const row of groups.iterate()) {
          const values = timestamps.parse(JSON.parse(String(row.stamps)));
          total -= values.length - currentCount(values);
        }
        return { total, records: this.current([...names, UNKNOWN]) };
      },
      'read',
    );
  }
  export(): string {
    return canonicalJson(this.history()) + '\n';
  }
  stats(): Statistics {
    const history: Advisory[] = [];
    const digests: string[] = [];
    for (const row of this.#db.prepare('SELECT * FROM revisions ORDER BY digest').iterate()) {
      // Only reuse a stored digest after checking it against the validated payload.
      history.push(decode(row));
      digests.push(String(row.digest));
    }
    return summarize(history, digests);
  }
  validate(): Statistics {
    if (this.#db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
      throw new Error('SQLite integrity check failed');
    return this.stats();
  }
  close(): void {
    this.#db.close();
  }
  [Symbol.dispose](): void {
    this.close();
  }
}

/** Build only at a new path. No replacement of user files or implicit directories. */
export function buildDatabase(path: string, records: readonly unknown[]): Statistics {
  closeSync(openSync(path, 'wx'));
  try {
    using db = new AdvisoryDatabase(path);
    db.import(records);
    return db.validate();
  } catch (error) {
    unlinkSync(path);
    throw error;
  }
}
