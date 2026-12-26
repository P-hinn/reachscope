# Open the local explorer

```sh
pnpm run explorer:build
```

Open `apps/explorer/dist/index.html` directly. The production file embeds the UI,
fonts, sample data and research results. It requires no server, login or telemetry.
The original file can be copied to another local directory.

## Load a file

Select **Open JSON** and choose a ReachScope v1 export up to 64 MiB.

| Command with JSON output | Available evidence                                                   |
| ------------------------ | -------------------------------------------------------------------- |
| `inventory`              | Source observations and diagnostics                                  |
| `advisories`             | Inventory and matching records, including declared range comparisons |
| `db export`              | Current records selected from full revision history                  |
| `benchmark`              | Method metrics and case-level predictions                            |

Use the project switcher to return to a sample. Reload to clear imported data.
Only the preferred color mode is persisted. An inventory alone has no advisory
records. A database export alone has no project evidence. The included research
results refer to the controlled fixtures.

## Navigate

Use Ctrl+K or Command+K to search for views, packages, advisory IDs or symbols.
Select an observation for its reason and limits. Select a record for affected
blocks and field provenance. Escape closes a dialog. On small screens the menu
button opens navigation, and wide data tables scroll horizontally.

A static HTML report from the CLI is a separate, script-free alternative for
a single scan. Treat both formats as potentially sensitive local data.
