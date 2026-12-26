# Run the first scan

## Already have an offline kit?

Extract `reachscope-0.1.0-offline.tar.gz` and enter the extracted directory.
Use `node reachscope.mjs doctor --offline`. To scan, run
`node reachscope.mjs inventory "/path/to/project" --offline`. Open
`explorer.html` directly. No package manager or install step is needed.

## Build a local checkout

Use Node.js 26 LTS and pnpm 12.31.0. This release is prepared for local use.
From the repository root, install the workspace and build the CLI.

```sh
pnpm install --frozen-lockfile
pnpm run build:code
pnpm reachscope doctor --offline
```

The first install normally downloads packages. With the locked packages and
registry metadata in your local caches, add `--offline` to the install command. ReachScope itself does
not need a network connection for scans, local imports or benchmarks.

## Inspect an example

```sh
pnpm reachscope inventory examples/typescript-project
pnpm reachscope inventory examples/vue-project --format json --output vue.json
pnpm reachscope advisories examples/monorepo-project --format html --output review.html
```

The CLI leaves example dependencies uninstalled. Output files use exclusive creation.
Choose a new path on repeat runs. Open the HTML report in a browser or load the
JSON file in the [explorer](./explorer).

## Scan your own sources

Pass a project directory as the first positional argument. Quote paths containing
spaces. For shell pipelines, run the compiled entry directly.

```sh
node apps/cli/dist/bin.js inventory ./apps/frontend --offline --format json
```

The project root defines the scan boundary. Select the monorepo root when an app
imports sibling workspace packages. A scan never runs a package script, resolves
an external plugin, installs target dependencies or emits into the target by default.

## Supply advisory data

An unset default database uses the bundled sample in memory. To use your own OSV
snapshot, choose an explicit file and reuse it for the scan.

```sh
pnpm reachscope db update ./osv-records --database local.sqlite --offline
pnpm reachscope db validate --database local.sqlite
pnpm reachscope advisories ./apps/frontend --database local.sqlite --offline
```

See [advisory data](/reference/data) for attribution and limits.
