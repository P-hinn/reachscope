# Phase 3 · TypeScript and CLI

Implemented a read-only compiler host, declaration traversal and package-level
advisory join. The first multi-config test reproduced a compiler assertion when a
workspace entry ended in .ts. Enabling TypeScript extension imports in the no-emit
program fixed it. Another test showed a sibling base config overwriting paths.
Corrected ordering and added negative alias and factory-result cases.

Checked the example projects with the built CLI. Subprocess tests cover offline
handling, normal and diagnostic statuses, no target writes, loader isolation,
exclusive outputs, DB rebuilds, JSON and incomplete metadata. The test containing a
lifecycle script and plugin produced no marker file or target installation.
