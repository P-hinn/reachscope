# @reachscope/vue-analyzer

`analyzeVue(source, filename?)` returns Inventory v1 for one Vue 3 SFC.
`projectVue(file, source)` produces a private virtual input with source offsets for
the TypeScript analyzer. Core enables this projection for project scans.

The official SFC and DOM parsers identify blocks, script setup, template expressions,
event handlers, directives, components, loop and slot scopes. Static method aliases
and immediate setup returns can expose a binding in the Options API. A component tag
and a bare handler are references. A call requires an explicit call expression.
Only the original source positions are reported. Preprocessors, external blocks,
mixins, dynamic components and missing registrations can produce diagnostics.
See ADR 4 for limitations. No Vue runtime or application plugin is loaded.

`ProjectionMap` provides the offset map used by framework adapters.
Use `raw(text)` for synthetic scaffolding and
`add(text, offset, method, rawSource?, component?)` for source segments.
`locate(offset)` maps a virtual offset back to the original UTF-16 position.
Unmapped scaffolding yields `undefined`. See the core Svelte adapter for
an example that shares this mapping without renaming the original file.
