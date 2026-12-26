---
layout: home
hero:
  name: ReachScope
  text: Trace library usage in TypeScript and Vue.
  tagline: Connect npm advisories with source locations, explicit evidence and known gaps. Work entirely on your machine.
  actions:
    - theme: brand
      text: Run the first scan
      link: /guide/start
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
    details: Reproduce three approaches on 158 controlled cases and a separate set of 32 stress cases. Inspect the misses as well as the matches.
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
