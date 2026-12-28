import type { DatabaseSync } from 'node:sqlite';

// RSC1 distinguishes this file from unrelated user databases.
const APPLICATION_ID = 0x52534331;
const migrations = [
  `CREATE TABLE revisions (
    digest TEXT PRIMARY KEY NOT NULL,
    advisory_id TEXT NOT NULL,
    package TEXT NOT NULL,
    modified TEXT NOT NULL,
    payload TEXT NOT NULL CHECK(json_valid(payload))
  ) STRICT, WITHOUT ROWID;
  PRAGMA application_id = ${APPLICATION_ID};`,
  `CREATE INDEX by_package ON revisions(package, advisory_id, modified DESC);
   CREATE INDEX by_id ON revisions(advisory_id, package);`,
];

export const databaseVersion = migrations.length;

export function transaction<T>(
  db: DatabaseSync,
  work: () => T,
  mode: 'read' | 'write' = 'write',
): T {
  db.exec(mode === 'read' ? 'BEGIN' : 'BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function schemaVersion(db: DatabaseSync) {
  const id = db.prepare('PRAGMA application_id').get()?.application_id;
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
  if (
    id !== APPLICATION_ID &&
    (id !== 0 || version !== 0 || db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get())
  )
    throw new Error('Expected a ReachScope database');
  if (version > databaseVersion || version < 0)
    throw new Error(`Unsupported database version ${version}`);
  return version;
}

export function migrate(db: DatabaseSync, readOnly: boolean): void {
  db.exec('PRAGMA trusted_schema = OFF; PRAGMA busy_timeout = 5000;');
  // Read the identity, version and schema from one snapshot. Opening an
  // up-to-date database should not need a writer lock.
  if (transaction(db, () => schemaVersion(db), 'read') === databaseVersion) return;
  if (readOnly) throw new Error('Run reachscope db update to migrate this database');
  transaction(db, () => {
    // Another writer may have initialized this file since the first read.
    const version = schemaVersion(db);
    for (const [index, sql] of migrations.entries()) {
      if (index >= version) db.exec(sql + ` PRAGMA user_version = ${index + 1};`);
    }
  });
}
