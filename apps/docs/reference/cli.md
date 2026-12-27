# CLI and settings

After building from source, prefix each command below with `pnpm`. For a local
installation of the packaged CLI, use `reachscope` directly.

```text
reachscope usage <package> [directory]
reachscope impact <module> [directory] [--symbol <name>]
reachscope breaking-changes [directory] --before <file> --after <file> [--package <name>]
reachscope migration [directory] --before <file> --after <file> --package <name>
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

See [usage and change impact](./semantic) for declaration requirements and examples.

## Common options

| Option                          | Behavior                                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `--config <file>`               | Read the given JSON file. The default is reachscope.config.json in the current working directory.                            |
| `--database <file>`             | Use a specific SQLite path. Missing explicit read targets fail.                                                              |
| `--format terminal\|json\|html` | Choose a rendering for inventories, advisory reports, benchmarks or statistics. Database history and export always use JSON. |
| `--output <file>`               | Create a new report file, refusing to replace an existing one.                                                               |
| `--offline`                     | Deny any OSV network request. Local scans never initiate one.                                                                |
| `--debug`                       | Send phase messages and exception details to stderr.                                                                         |
| `--no-progress`                 | Disable interactive stage messages.                                                                                          |
| `--no-color`                    | Suppress ANSI terminal colors.                                                                                               |
| `--fail-on-diagnostics`         | Return 2 after reporting source diagnostics.                                                                                 |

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

0 indicates command completion, including reports with advisories. 1 indicates an
invalid command, data error or I/O failure. 2 indicates explicitly requested diagnostic failure or a divergent incremental comparison. The number of matching advisories never determines the exit code.

## Troubleshooting

Run `doctor --offline` to see the selected data source. Use `db update` on a writable
backup when a local database needs migration. A validation error includes field
paths where available. Progress goes to stderr, so stdout can be parsed independently.
