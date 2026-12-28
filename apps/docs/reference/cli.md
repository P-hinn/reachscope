# CLI and settings

After building from source, prefix each command below with `pnpm`. For a local
installation of the packaged CLI, use `reachscope` directly.
Use `-h` or `--help` after a command to list its arguments. Use `-V` or
`--version` to print the version of the executable.

```text
reachscope usage <package-or-entry> [directory] [--symbol <name>]
reachscope impact <module> [directory] [--symbol <name>]
reachscope breaking-changes [directory] --before <file> --after <file> [--package <name>]
reachscope migration [directory] --before <file> --after <file> --package <entry> [--fail-on-review]
reachscope benchmark --validation | --framework | --incremental
reachscope init
reachscope doctor
reachscope inventory [directory]
reachscope advisories [directory]
reachscope db update [input]
reachscope db build [input]
reachscope db validate [input]
reachscope db stats
reachscope db history [id]
reachscope db export
reachscope benchmark [--challenge] [--baseline]
```

Use the canonical npm package name even when a project imports an npm alias.
For `usage`, a package includes its subpaths. A specific entry such as
`@demo/colors/browser` selects that entry. `--symbol` matches the original
export and its members. Dynamic candidates remain visible. For a declaration
comparison the package argument always selects one entry point.
See [usage and change impact](./semantic) for declaration requirements and examples.

## Database options

Both `db update` and `db build` accept these options. Update adds revisions
to a database. Build requires a new path. Omit the input and `--osv` to use
the bundled sample. For reproducible builds, keep a local copy of the input.

- `--osv <id>` requests a single record from OSV. It cannot be combined with
  local input. Offline mode blocks the request.
- `--license <name>` and `--attribution <text>` record known data terms and
  credit for raw OSV records. Use verified information from the publisher.
- `--source <uri>` labels the origin of local OSV input. It never fetches that
  URI. A remote lookup records the OSV endpoint as the source.

See [advisory data](./data) for revision handling, validation and attribution.

## Common options

`-f` and `-o` are short for `--format` and `--output`. Omit optional arguments
to use defaults. An explicitly empty value such as `--database ""` fails
before the action runs. This also applies to an empty input or filter.

| Option                          | Behavior                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `--config <file>`               | Read the given JSON file. The default is reachscope.config.json in the current working directory.             |
| `--database <file>`             | Use a specific SQLite path. Missing explicit read targets fail.                                               |
| `--format terminal\|json\|html` | Choose the rendering for analysis, benchmark and status reports. Database history and export always use JSON. |
| `--output <file>`               | Create a new report. Existing files, the selected database and its SQLite companion paths are refused.        |
| `--offline`                     | Deny any OSV network request. Local scans never initiate one.                                                 |
| `--debug`                       | Send phase messages and exception details to stderr.                                                          |
| `--no-progress`                 | Disable interactive stage messages.                                                                           |
| `--no-color`                    | Suppress ANSI terminal colors.                                                                                |
| `--fail-on-diagnostics`         | Return 2 after reporting source diagnostics.                                                                  |

`init` writes an offline configuration exclusively. Unknown settings are rejected.

```json
{
  "schemaVersion": 1,
  "offline": true,
  "exclude": ["**/generated/**"],
  "format": "terminal",
  "database": "./advisories.sqlite"
}
```

The database key is optional. Its path resolves relative to the config file.
CLI paths resolve relative to the working directory. Offline mode in either place
takes precedence. Backslashes in JSON paths require escaping.

## Exit codes

| Code | When it occurs                                                                         |
| ---- | -------------------------------------------------------------------------------------- |
| 0    | Completed, including when a report contains advisories or migration tasks by default.  |
| 1    | Invalid command, invalid input, or I/O error such as a pre-existing output file.       |
| 2    | Diagnostics with `--fail-on-diagnostics`, or a divergent incremental benchmark result. |
| 3    | `migration --fail-on-review` completed and its `tasks` array is nonempty.              |

Status 2 takes precedence over 3. Both options write the report before
returning the status. A review task identifies work to inspect, which may
include uncertain evidence. The number of advisory matches never determines
the exit code. Use `node apps/cli/dist/bin.js` directly for machine-readable stdout.

## Troubleshooting

Run `doctor --offline` to see the selected data source. Use `db update` on a writable
backup when a local database needs migration. A validation error includes field
paths where available. Progress goes to stderr, so stdout can be parsed independently.

The executable loads compiler modules only for analysis and benchmark commands.
When piping large results to another program, let the reader consume the entire
stream. Closing it early can produce a write error (`EPIPE`) and exit 1. Use
`--format json --output review.json` to save a complete report before inspecting
part of it. Choose a new path for each run. Keep the
[SQLite companion paths](./data.md#import-and-rebuild) free.
