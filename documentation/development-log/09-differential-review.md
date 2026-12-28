# Differential review · 2026-12-27 to 2026-12-28

## Baseline and scope

Started with a clean checkout of `3b4b9246c2f80460111251b6c465a8705b57efc1`.
On macOS arm64 with Node 26.15.1 and pnpm 12.31.0, the original 118 tests in
14 files passed. Reproduced the six v1 and eight v2 comparisons, built the
workspace, regenerated the schemas and sample, and ran the browser and
package checks before editing. The [replay decision](../decisions/0008-replay.md)
records how the reference stays executable. Verified all 44 files against
the original Git objects. Seventeen files now require original copies. Keep
the remaining shared inputs under digest checks.

## Analysis and decisions

- A semantic scan was doing duplicate discovery and compilation. Share the
  file map, compiler program, checker and syntax diagnostics. Removed the
  second directory walker, unused document data and repeated per-site scans.
- Regression tests exposed stable CommonJS aliases being lost, ambiguous
  object writes being treated as known and type-only barrels contributing
  value evidence. Added bounded traces, branch-aware alternatives and
  explicit uncertainty. An early escape rule also rejected valid namespace
  and read-only uses. The position and transfer controls caught these losses.
- Use actual module resolution for local groups, compiler options per source
  and declared workspace entry points. A first custom filename index still
  disagreed with full analysis after 125 edits. Group changes now invalidate
  both old and new consumers. Unsupported project-wide effects trigger a
  full pass. Preserve ownership of cached results when callers mutate inputs
  or returned reports.
- Check original positions in Vue expressions, component scopes, Svelte
  branches, JSX references and dynamic import handlers. Unsupported mappings
  produce diagnostics. The oversized file test also checks that
  other sources remain visible when the CLI returns status 2.
- Review one declaration entry point at a time. Include value-only removals,
  indirect local type changes and affected sites. Test the guides with an
  alias and a separate consumer of a nested type. A review task can remain
  useful even when the TypeScript compiler still accepts the consumer.

The [German experiment report](../../research/experiments/05-gegenpruefung.md)
contains the protocols, negative controls, retained intermediate results and
limitations. The work below concerns engineering and packaging.

## Storage and command line

- A finite comparison across 10,496 generated version checks found 309
  discrepancies before the interval correction and none on the same inputs
  afterwards. Ambiguous comparisons retain their advisories.
- Reuse only validated revision digests and compare timestamps beyond
  millisecond precision. Verify the resulting history inside the import
  transaction. Refuse an empty input or a wholly unrelated ecosystem.
- Reserving a report after modifying a database allowed an output collision
  to hide a successful import. Reserving it first still failed when SQLite
  removed its own journal at commit. Reject aliases of the database and
  its companion files by identity. Test both creation and update.
- In a local first-open stress test, 6 workers opened 25 fresh files. Of
  150 attempts, 105 encountered existing tables and 3 observed inconsistent
  database identification. Read identity and version in one snapshot and
  recheck both after acquiring the write lock. Four subsequent runs had
  zero failures in 600 attempts. The committed test also checks all 150
  distinct records after concurrent imports. A forced interleaving verifies
  that an unrelated table remains untouched.
- The standalone executable now loads compilers when an analysis needs
  them. The programmatic entry keeps synchronous Commander actions. An
  early pipe close now returns status 1 with a short message. Debug and
  parser messages use the terminal control filter.

### Local engineering timings

Tested on macOS arm64. For each CLI command, compared the executable just
before deferred loading with the one immediately afterwards. Started a
fresh Node process per observation, alternated order, discarded one warm-up
pair and compared stdout byte for byte. These are medians of 12 observations
per executable in milliseconds. There is no performance threshold in CI.

| Command     | Before |  After |
| ----------- | -----: | -----: |
| `--version` | 212.60 |  60.47 |
| `--help`    | 212.62 |  60.32 |
| `doctor`    | 196.66 |  64.07 |
| `db stats`  | 196.29 |  64.84 |
| `inventory` | 218.85 | 219.14 |
| `usage`     | 230.49 | 230.02 |

The first four commands avoided compiler loading. The small TypeScript
inventory and entry-point usage examples took similar time in both builds.
In a separate in-process check, formatting 20,000 synthetic inventory rows
went from 28.46 to 5.43 ms with control replacement directly on strings.
This used two warm-up pairs and 12 alternating pairs. Verified equal output
on the generated report and for every single UTF-16 code unit followed by
a supplementary character. This measures formatting alone.

## Distribution

An offline install from a populated store still failed with
`ERR_PNPM_NO_OFFLINE_META` on a fresh Linux consumer. Prepared the missing
registry metadata for pinned dependencies, then ran the verification in
an isolated container with networking disabled. Only the ReachScope
workspace and packaged consumers were installed.

The default archive encoded host timestamps and extended attributes.
Normalizing staging metadata solved repeated builds on one system but the
two system writers still differed in numeric fields and path splitting.
The [bounded archive writer](../decisions/0006-distribution.md) produced
the same files on both systems. Independent readers checked the contents.
After extraction with each system's tar program, the CLI ran with Node alone.
The early comparison covered 1,849 archive entries. The standalone command
loader later added four compiled and declaration files. For the resulting
1,853 entries, independently compared paths, order, modes, IDs, timestamps,
sizes and content hashes. All 18 release files matched byte for byte between
the working tree, a clean macOS build under a path with spaces and Unicode,
and a Debian arm64 container with networking disabled.

The extended `pnpm release:verify --compare-reports` command repeats 30 command
variants in three formats. All 90 outputs matched the extracted kit. Tested
the failure path with different bytes, a wrong status and a write to both
stdout and a file. The examples remained unchanged.

## Code review checks

The local suite reached 528 tests in 21 files before adding the three
report comparison controls. Ran the 528 tests again with
V8 instrumentation on Vitest workers and CLI processes. This guided extra
checks of the public measurement and statistics functions, malformed
templates, file size diagnostics and all four v1 prediction variants.
Remaining uncalled named functions in that scan included TypeScript
disposal helpers and the compiler host's newline and forbidden emit
callbacks. The check cannot establish branch completeness.

Extra TypeScript checks with `noUnusedLocals` and `noUnusedParameters`
passed for the production workspaces. Running the same flags on the root
test project found the deliberately unused `paint` import in the historical
[import-only control](../../research/benchmarks/v1/libraries/ink/control/imported.ts).
Removing it would change the experiment. The ordinary `pnpm check` passed.

## Public API check

Built the original revision separately and examined all 15 package entry
points. TypeScript initially treated identically versioned packages as one
copy. Gave the older workspace packages distinct identities in the comparison
host without changing their files. The check then caught a wider change-code
union, changed signature fields and an unnecessarily wide review quality.
A previously exhaustive consumer failed at compile time and threw when it
encountered a value-only removal.

Preserved the two-argument API and added an explicit detailed mode. The CLI
uses the latter. The strict comparison now retains all 154 original export
names counted across entry points, including re-exports. The compiler saw
distinct private field identities for separate installations of `Session`
and `AdvisoryDatabase`. Checked their public members and constructors
structurally in a second strict compilation. Both passed. This checks
declaration compatibility and cannot guarantee identical application behavior.
The installed consumer now checks both modes and four documentation snippets.

Kept the original v3 files and [revision 3.1](../../research/results/v3.1/README.md)
separate. Rebuilt v3 using the reverse patch in a clean, offline copy.
The original verification and extended edit checks passed. The revised
experiment compares all 16 deterministic files and measures time and
memory separately. Neither run changes the historical v1 or v2 results.

## Documentation checks

The generated 404 file has no static main heading. Verified its rendered
heading and skip link in Chromium, including navigation to an unknown path.
The first axe run found low contrast in syntax highlighting, code language
labels and the home page action. It also found mismatched visible and
accessible names and nested controls in the local search. Adjusted the
theme and limited a Vue compiler transform to the VitePress 1.6 search
component. No dependency files or analyzed sources are modified.

The simplified Playwright snapshot did not include the search field's
name. Direct inspection of the Chromium accessibility tree showed that
the name was present. A separate keyboard check reproduced lost focus
after Escape. The theme now restores focus to the opener on dismissal.
Tested both the search button and a link that had focus before Ctrl+K.

`pnpm test:docs` builds the site and intercepts requests for known static
files with networking disabled. Checked all 12 pages and the unknown
path at 320, 390 and 1,270 pixels in light and dark mode. Exercised local
search, active selection, empty results and navigation to the documented
`compareApi` example. The axe checks cover both themes at the narrowest
and widest sizes, plus the open desktop search. These checks do not replace
manual use of assistive technology. In two separate temporary copies,
an invalid fragment and a blocked external image each caused the expected
failure. The unmodified build passed.

## CLI argument review

Compared the registered Commander commands and long options with the CLI
guide. The guide omitted five option names, including four flags documented
separately for advisory data. The `doctor` message only mentioned
`db update --osv ID`, although `db build --osv ID` can issue the same request.
Exercised both commands with an in-process fetch stub. A local source label
never triggered a lookup. An explicit online ID requested only the expected
OSV URL. Offline and mixed inputs failed before either a fetch or a write.
Verified attribution and the recorded source through SQLite export.

Six of seven empty arguments previously returned success. An empty database
option could choose the default database, an empty input or OSV ID could
import the sample and an empty output path could send a report to stdout.
An empty inventory directory produced a filesystem error. The common
pre-action check now rejects all seven before starting the action. The tests
use an isolated home and check that no output or database is left behind.

## Final verification · 2026-12-28

Ran the following sequence with Node 26.15.1 and pnpm 12.31.0 in the macOS
arm64 working copy, a fresh macOS arm64 copy under a path with spaces and
Unicode, and a fresh Debian arm64 container with networking disabled. Both
fresh installations used the frozen lockfile and an offline store.

```sh
pnpm check
pnpm build
pnpm schema
pnpm seed
pnpm research:verify
pnpm research:v2:verify
pnpm research:v3:verify
pnpm research:v3:stress
pnpm test:explorer
pnpm test:docs
pnpm release:verify --compare-reports
```

Each run passed 546 tests in 22 files, type checking, ESLint, Prettier
and all 11 builds. The regenerated data was unchanged. All 30 deterministic
comparisons agreed across runs, including the 37,493-step edit experiment.
The explorer passed on nine routes at five widths, with keyboard, theme,
local import and axe checks. The documentation checks above also passed.

Compared all 90 CLI outputs and exit codes per run. All 18 distribution
files were byte-identical across the three builds. On macOS independently
compared 118 compiled, documentation and license files from the nine npm
archives to the local sources and builds. Also enumerated 20 value-taking
option registrations. The 42 empty-value calls per launcher, including
short and equals forms, returned status 1 with no stdout or changes to
the fixture files on both the macOS workspace and extracted kit.

The checks were local. No Windows run, hosted workflow or publication was
performed for these changes. The final documentation-only update was
followed by another workspace check and build.
