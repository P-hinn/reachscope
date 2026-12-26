# Architecture

The CLI coordinates independent data and source pipelines. OSV JSON is converted to
versioned, validated package records. SQLite stores immutable revisions and indexes.
An inventory is computed directly from source files. A read-only join connects both
by package identity, retaining unknown metadata and contradictory records. The
reporter and explorer consume values, with no role in symbol resolution.

The shared workspace owns serializable contracts. The TypeScript analyzer owns the
compiler host and symbol traversal. Vue supplies mapped virtual source and diagnostics.
Core owns the join and never makes a risk decision. Benchmark adapters consume the
same public analysis interface used by applications. Resource observations live
outside stable predictions.

Persistent data is explicit. Normal scans use in-memory state, never evaluate a
project entry point, start a package manager or contact a remote service. Database
updates are separate commands. Treat file paths, advisory text and metadata as
untrusted input in every renderer. Display one-based UTF-16 line and column locations.
