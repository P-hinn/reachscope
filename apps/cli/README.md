# @reachscope/cli

ReachScope collects static API observations and joins local npm advisory metadata.
Requires Node.js 26. Use `reachscope --help` to list commands. Begin with
`reachscope inventory . --offline` or `reachscope advisories . --format json`.
Use `reachscope db update path/to/osv.json` for a local import. The default sample
has limited coverage. The distribution includes data license information in
`dist/DATA-LICENSE.md`. Program code is Apache-2.0.

Both `db update --osv ID` and `db build --osv ID` can request one public record.
Use `--offline` to block both lookups. Omit an optional argument to use the
default. An explicitly empty value such as `--database ""` fails before the
action runs. This also protects scripts that expand empty shell variables.

Create a program with `createCli()` or run the process entry with `run(argv)`.
The latter writes to stdout/stderr and sets process.exitCode. A scan is read-only
unless an explicit new output path is supplied. No target installation is required.
Use `await createCli().parseAsync(args, { from: 'user' })` when embedding a mix
of synchronous scans and asynchronous commands such as `db update`. The
executable defers loading compiler modules until an analysis needs them.
It reports a failed stdout write as an I/O error. Embedders own their streams.

Use `--format json` for machine output, or `--format html --output report.html`
for a portable static report. `reachscope benchmark --challenge` compares three
methods on a separate synthetic stress set. Use `--fail-on-diagnostics` to return
status 2 when a scan produces diagnostics. Invalid input and I/O errors return 1.
Command success including a report with advisory matches returns 0.

## API usage and migration

```sh
reachscope usage palette/browser . --symbol mix --offline
reachscope impact src/bridge.ts . --symbol render --offline
reachscope breaking-changes --before old.d.ts --after new.d.ts
reachscope migration . --package palette/browser --before old.d.ts --after new.d.ts --format json --fail-on-review
```

Supply one self-contained declaration file per version and specify the same
entry point used by the declarations. A root usage query includes subpaths.
A migration targets one entry. The JSON `review` array lists all changes, including
information-only entries and unobserved exports. The optional
`--fail-on-review` returns 3 after writing a report with migration tasks.
If both checks trigger, status 2 takes precedence. A task requests inspection.
The consumer may still compile. Static observations do not establish execution.

Run `reachscope benchmark --validation`, `--framework` or `--incremental`
separately for the semantic suites. No command installs or runs target code.
