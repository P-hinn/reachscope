# @reachscope/cli

ReachScope collects static API observations and joins local npm advisory metadata.
Requires Node.js 26. Use `reachscope --help` to list commands. Begin with
`reachscope inventory . --offline` or `reachscope advisories . --format json`.
Use `reachscope db update path/to/osv.json` for a local import. The default sample
has limited coverage. The distribution includes data license information in
`dist/DATA-LICENSE.md`. Program code is Apache-2.0.

Create a program with `createCli()` or run the process entry with `run(argv)`.
The latter writes to stdout/stderr and sets process.exitCode. A scan is read-only
unless an explicit new output path is supplied. No target installation is required.

Use `--format json` for machine output, or `--format html --output report.html`
for a portable static report. `reachscope benchmark --challenge` compares three
methods on a separate synthetic stress set. Use `--fail-on-diagnostics` to return
status 2 when a scan produces diagnostics. Invalid input and I/O errors return 1.
Command success including a report with advisory matches returns 0.
