# Static analysis examples

These are source fixtures for ReachScope. Leave dependencies uninstalled and
inspect them from the workspace root after `pnpm run build:code`.

| Example | Command | What to inspect |
| --- | --- | --- |
| TypeScript | `pnpm reachscope inventory examples/typescript-project --offline` | An alias reaches a named export through a barrel and a path mapping. Compare the type-only import and the computed key. |
| Vue 3 | `pnpm reachscope inventory examples/vue-project --offline` | Follow a computed getter in script setup, two calls in a template, a component tag and an Options API method. |
| Monorepo | `pnpm reachscope inventory examples/monorepo-project --offline` | A cross-workspace re-export and a CommonJS loader use different configuration roots. |

For a report with all matching advisory data run `pnpm reachscope advisories
examples/typescript-project --offline --format html --output example.html`.
Declared ranges are synthetic input for a static comparison. They are unsuitable
as recommended versions for an application. The two benchmark libraries and
the separately executable controls live under `research/benchmarks/v1/libraries`.

The api-change example contains two self-contained declaration snapshots, a
barrel and a TSX consumer. Run `pnpm reachscope usage @demo/canvas examples/api-change`
from the workspace root. The [upgrade guide](../apps/docs/reference/semantic.md)
shows how to compare versions and inspect the consumer path. Do not install
or run the example.

## Check an aliased subpath before an upgrade

```sh
pnpm reachscope usage @demo/colors examples/entrypoint-upgrade --symbol mix
pnpm reachscope usage @demo/colors/browser examples/entrypoint-upgrade --symbol mix
node apps/cli/dist/bin.js migration examples/entrypoint-upgrade --package @demo/colors/browser --before examples/entrypoint-upgrade/before.d.ts --after examples/entrypoint-upgrade/after.d.ts --offline --format json --fail-on-review
```

The manifest declares an npm alias. The first command shows the package
across entry points. The second isolates `palette/browser` at
`client.ts:4:43`. The last command deliberately exits with status 3 after
writing JSON. Both tasks concern that one call to `mix`. Review its argument
and how the return value is used. Neither the server nor the root entry
belongs to that comparison.

## Inspect an indirect type change

```sh
pnpm reachscope migration examples/indirect-change --package @demo/jobs --before examples/indirect-change/before.d.ts --after examples/indirect-change/after.d.ts --offline
```

Both versions declare `run(input: Input): void`. The nested `Options.enabled`
field changes from string to boolean. Follow the `Input → Options` evidence
to the declaration, then inspect `start` in `app.ts:3:1`. Both names refer to
the same library function. Add `--format json` for structured type evidence.
