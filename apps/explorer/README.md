# ReachScope Explorer

Run `pnpm explorer:build` from the workspace root. Open `dist/index.html` in a
modern browser, even offline. The file embeds the UI, data, fonts and license
notices. See the [usage guide](../docs/guide/explorer.md) for imports and keys.

`pnpm explorer:dev` starts a loopback-only development server. To exercise the
production artifact, install the Playwright Chromium browser once with
`pnpm exec playwright install chromium` and run `pnpm test:explorer`. The test
copies the HTML to an isolated directory and disables browser networking.
Never put private project scans in the example data generator.
