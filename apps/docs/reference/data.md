# Advisory data

ReachScope normalizes [OSV JSON](https://ossf.github.io/osv-schema/) into
versioned records for npm. A record describes one advisory ID and package. Separate
affected blocks remain distinct. An unassigned package remains UNKNOWN and is
included for review. Explicit non-npm blocks are outside this dataset.

## Import and rebuild

```sh
reachscope db update data/advisories/v1.json --database sample.sqlite --offline
reachscope db export --database sample.sqlite --output history.json
reachscope db build history.json --database rebuilt.sqlite
reachscope db stats --database rebuilt.sqlite
```

An input may be a JSON object, an array or a directory of immediate JSON files.
Supply regular files. An empty input or a batch containing only non-npm
records fails with exit code 1. Without input, update and build use the bundled
sample. Use a fresh output path for the report. An existing report or a report
that points to the database stops the operation before importing records.
Keep SQLite's companion paths free as well. For example, with `--database
sample.sqlite`, the names `sample.sqlite-journal`, `sample.sqlite-wal` and
`sample.sqlite-shm` are reserved. A conflicting report fails with status 1.
The update verifies the resulting history inside the import transaction.
A later output write failure can still occur after a successful commit.
Both `db update --osv ID` and `db build --osv ID` request one public record
from the fixed OSV API origin. Offline mode blocks both requests. No project
data is sent. The default file
is `~/.reachscope/advisories.sqlite`. Read-only commands fall back to the
bundled sample in memory if the default file does not exist.

Concurrent updates use SQLite transactions. A writer rechecks the schema after
obtaining the lock, so another process can complete initialization first. A
lock held for more than five seconds may still result in a busy error. For
reproducible snapshots use `db build` with a separate new file per job.

## Interpret fields

Identity includes the advisory ID, OSV ID, CVE and GHSA identifiers and aliases.
Each block contains explicit versions, ordered ranges and available functions.
A fixed version comes from an explicit fixed event outside a Git range. Unsupported
or absent data is UNKNOWN. A verified flag describes the input's review status.
An imported record begins UNVERIFIED. The quality field measures function-list
presence across blocks. A list can be incomplete or incorrect despite being present.

String arrays in `affected[].ecosystem_specific.functions` and
`affected[].database_specific.functions` are recognized as producer extensions.
Divergent lists retain both sets with a conflict marker. Prose and source patches
are never mined. Per-field provenance uses JSON Pointers and records whether
each scalar was copied, missing, supplied externally or derived by normalization.

## Revisions and validation

The content digest deduplicates exact repeats. Newer known timestamps supersede
older ones within an ID and package. Unknown timestamps, ties and withdrawals stay
visible. Export includes every historical revision. Validation checks SQLite
integrity, index fields, content digests and Zod contracts. Rebuilds are sorted.
Compare the snapshot digest across SQLite versions.

## Data terms

The included sample credits the [GitHub Advisory Database](https://github.com/github/advisory-database)
contributors via OSV.dev under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
ReachScope projected and normalized selected fields. Keep attribution and note
your changes. Other providers have [different data terms](https://google.github.io/osv.dev/data/).
Check them before redistributing. For raw OSV files, supply known metadata with
`--license`, `--attribution` and optionally `--source`. Program code is Apache-2.0.

An npm identity requires both a name and a known npm ecosystem. Missing
attribution remains visible under UNKNOWN. In a partially covered record, inspect
the function information for every affected block. Scoped reports retrieve
matching and unassigned records from one SQLite snapshot. Use `db validate` for
a full integrity check of all stored revisions.
