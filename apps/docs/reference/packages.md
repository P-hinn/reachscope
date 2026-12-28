# Package interfaces

The Node packages use ESM and ship TypeScript declarations. Workspace examples
below assume the named packages are linked or installed.

```ts
import { analyzeFiles, assess } from '@reachscope/core';
import { AdvisoryDatabase } from '@reachscope/database';
import { importRecords } from '@reachscope/advisory-importer';
import { renderHtml } from '@reachscope/reporter';

export function review(source: string, records: unknown) {
  using db = new AdvisoryDatabase();
  db.import(importRecords(records));
  const inventory = analyzeFiles({ 'src/main.ts': source });
  return renderHtml(assess(inventory, db.current()));
}
```

| Package under @reachscope | Public entry points                                                                |
| ------------------------- | ---------------------------------------------------------------------------------- |
| shared                    | `advisorySchema`, `inventorySchema`, `canonicalJson`, `leafPaths`                  |
| advisory-importer         | `importOsv`, `importRecords`, explicit `fetchOsv`                                  |
| database                  | `AdvisoryDatabase`, `buildDatabase`, `currentRecords`, `statistics`                |
| typescript-analyzer       | `analyzeProject`, `analyzeFiles`, optional projection contract                     |
| vue-analyzer              | `projectVue`, `analyzeVue`, `ProjectionMap`                                        |
| core                      | `analyzeProject` and `analyzeFiles` with Vue, `compareRange`, `assess`             |
| reporter                  | `renderTerminal`, `renderHtml`, `renderBenchmark`, `renderSummary`, `semanticHtml` |
| benchmark                 | `loadCases`, `runBenchmark`, `summarize`, `measure`                                |
| cli                       | `createCli`, `run` and the reachscope executable                                   |

Browser consumers can import `@reachscope/core/contracts`,
`@reachscope/benchmark/contracts` and `@reachscope/database/snapshot` directly.
Validate imported JSON before displaying it. The CLI reports one-based lines and
UTF-16 columns. All paths in inventory entries are relative to the project root.

See [semantic analysis](./semantic) for the opt-in `@reachscope/core/semantic`
and `@reachscope/shared/semantic` exports. The lower-level
`@reachscope/typescript-analyzer/semantic` entry exposes the compiler pass,
component grouping and declaration comparison. Use the core entry for framework
projections. The benchmark package adds `synthetic`, `transfer`, `evaluate`,
`predict` and `validation`.

## Review a single export in memory

```ts
import { Session, compareApi, review, selectUsage } from '@reachscope/core/semantic';

const session = new Session();
const files = { 'src/app.ts': 'import { mix as paint } from "colors/browser"; paint(1)' };
const { report: analysis } = session.update(files);
const use = selectUsage(analysis, 'colors/browser', 'mix');
const changes = compareApi(
  'export function mix(x: number): string;',
  'export function mix(x: number): Promise<string>;',
);
const tasks = review('colors/browser', changes, analysis);
```

Inspect `use.sites`, `use.unresolved` and `analysis.diagnostics` together.
The review matches the original export and the exact entry point.
Pass the complete next snapshot to `session.update`, including unchanged
files. Omitting a path means deletion. Keep a separate session per project.

For data imports, `db.importWithStats(records)` returns insertion counts and
verified snapshot statistics in one transaction. `db.import(records)` is
sufficient when only insertion counts are needed.
