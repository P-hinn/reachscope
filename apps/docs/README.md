# ReachScope documentation

Use `pnpm docs:dev` at the workspace root to read the VitePress site on loopback.
`pnpm docs:build` builds the static site in this application's `dist` directory.
All source pages are also readable directly in this repository. Begin with the
[first scan](guide/start.md). The site's search index is local. No deployment
is part of the build.

After installing Chromium with `pnpm exec playwright install chromium`, run
`pnpm test:docs` from the workspace root. The test serves known build files
through Playwright request interception with networking disabled. It checks
local links and fragments, the fallback page, both color schemes, layout,
keyboard navigation, local search and selected axe rules. Manual testing
with assistive technology is still necessary.

VitePress 1.6 renders the search dialog as a button containing more controls.
A [Vue compiler transform](.vitepress/search.ts) adjusts the roles of the
dialog and result links during the docs build. The [theme](.vitepress/theme/index.ts)
restores focus on dismissal. When upgrading VitePress, run the browser checks
without these adaptations first and remove any that are no longer necessary.
