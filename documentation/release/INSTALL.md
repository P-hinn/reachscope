# Local ReachScope distribution

These instructions apply inside the generated release directory. Keep all nine
package archives, the manifest, workspace file and lockfile together. You can
open `reachscope-explorer.html` in a browser directly without installing anything.

The offline kit needs only Node.js 26 LTS. Extract the archive ending in
`-offline.tar.gz` and run `node reachscope.mjs doctor --offline` from its
directory. Keep its bundled node_modules tree intact.

For the individual package archives, use Node.js 26 LTS and pnpm 12.31.0.
From this directory run

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec reachscope doctor --offline
pnpm exec reachscope benchmark --challenge
pnpm exec reachscope inventory /path/to/your/project --offline
```

Use `--offline` on the install command as well when pnpm has cached both
the third-party packages and their registry metadata. Otherwise the first install contacts
the package registry. The nine ReachScope packages are read from local files.
Install only in this distribution. The project to inspect needs no installation.

Create a standalone report with `pnpm exec reachscope advisories /path/to/your/project
--format html --output review.html --offline`. Use a new output name per run.
The bundled sample contains four advisory IDs and no function lists. A scan
does not establish which dependencies were executed or whether a project is safe.

`SHA256SUMS` lists local file digests for comparison with a trusted copy.
The checksums are unsigned. See `LICENSE` for program terms and `DATA-LICENSE.md`
for the separate advisory attribution and terms.
