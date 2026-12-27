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
