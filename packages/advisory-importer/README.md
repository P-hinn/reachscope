# @reachscope/advisory-importer

`importOsv(value, {source, license, attribution})` converts one parsed OSV record.
`importRecords(value, info)` accepts one record or an array of OSV and/or normalized
v1 records. `fetchOsv(id, info)` is the only network API and requires an explicit ID.
The caller owns network consent. No dependency or source data goes into a query.

Only npm affected blocks and records missing package attribution are retained.
Missing dates, aliases, metadata, licensing or attribution use UNKNOWN. The
[OSV specification](https://ossf.github.io/osv-schema/) leaves extension semantics
to producers. ReachScope accepts arrays of non-empty strings under each affected
block's `ecosystem_specific.functions` or `database_specific.functions`. A divergent
pair of lists yields CONFLICT and all distinct names. Unsupported structures stay
unknown. Function coverage says nothing about correctness or completeness.

The provenance map keys are JSON Pointers to every normalized scalar outside that
map. COPIED points to the original input field, SUPPLIED to caller metadata,
MISSING to an absent field or its enclosing object and DERIVED to a named normalization
rule. Quality counts affected blocks with explicit function lists. Verification
starts UNVERIFIED. Fixed versions come only from explicit non-Git fixed events.

A missing ecosystem cannot establish an npm identity. Affected blocks without
an explicit ecosystem or name remain visible under UNKNOWN. An explicit other
ecosystem is excluded. No package name is guessed from a URL or summary.
