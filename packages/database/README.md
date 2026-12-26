# @reachscope/database

Use `new AdvisoryDatabase(path, {readOnly: true})` for existing snapshots.
Omit the path for in-memory storage. Close with `close()` or a Node `using` statement.
`import(records)` inserts a single atomic batch, `history(id?)` and `export()`
include all revisions. `current(names?)` returns indexed package matches including
all newest ties and unknown timestamps. `validate()` checks integrity, hashes,
indexed values and contracts. `stats()` counts current records and historical rows.

`buildDatabase(newPath, records)` creates a fresh sorted snapshot exclusively.
Equal inputs are byte-reproducible on the tested SQLite build. Compare the logical
SHA-256 snapshot across SQLite versions. Migrations use application_id and
user_version and require a writable connection. Back up files before migrating.

`packageSnapshot(names)` reads a consistent snapshot with `records` for the
requested names and unassigned advisories, plus `total` for all current records.
Use `validate()` for a full integrity check. A scoped lookup decodes only relevant
payloads and uses the revision index to count ties and undated records.
