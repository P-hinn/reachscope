# Phase 6 · Reports and local browsing

Added standalone HTML reports, a Vue explorer, a VitePress reference site and
read-only CI jobs for three platforms. The explorer uses the same validated
objects as the CLI. Sample reports are generated from the three example trees.
Browser consumers import narrow schema and snapshot entry points to avoid
including the compiler or SQLite.

An early keyboard test exposed a dialog closing after a search selection.
Separating search dismissal from opening the result fixed the interaction.
A second formatting pass fixed four files that the initial style gate rejected.

On macOS arm64, 69 tests passed alongside type checking, linting, formatting,
all eleven workspace builds and comparison of five stable research artifacts.
Chromium opened a copy of the HTML file offline. The test exercised nine routes,
five viewport widths, both themes, keyboard search, malformed and valid JSON,
and automated axe checks. No external requests were observed. These tests
cover specific interactions and a subset of accessibility requirements.
The three-platform workflow has not been run remotely.
