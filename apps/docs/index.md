---
layout: home
hero:
  name: ReachScope
  text: Trace API changes to their callers.
  tagline: Analyze TypeScript, JavaScript and component templates locally. Compare declarations and inspect the evidence behind each decision.
  actions:
    - theme: brand
      text: Review an upgrade
      link: /reference/semantic
    - theme: alt
      text: Inspect the experiments
      link: /research
features:
  - title: Inspect each observation
    details: Follow imports, local aliases and Vue template bindings back to source positions. Review the method and confidence behind each entry.
    link: /guide/evidence
  - title: Keep uncertainty visible
    details: Inspect original OSV fields, licenses, conflicts and unknown function metadata. Matching records remain available for review.
    link: /reference/data
  - title: Test the method
    details: Compare five methods on synthetic inputs, inspect transfer cases and replay the historical benchmarks.
    link: /research
---

## A local review in three commands

After [building the workspace](/guide/start), try the supplied Vue example.

```sh
pnpm reachscope inventory examples/vue-project --offline
pnpm reachscope advisories examples/vue-project --format html --output review.html
pnpm reachscope benchmark --challenge
```

The bundled database is a four-advisory sample. A static call does not confirm
runtime execution. Missing observations cannot rule out risk.
