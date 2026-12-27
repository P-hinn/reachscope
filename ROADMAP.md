# Roadmap

The release is local and experimental. See [the implementation plan](PLAN.md) for phase gates.

- [x] 1 · Foundation and pre-measurement protocol
- [x] 2 · OSV data and SQLite revisions
- [x] 3 · TypeScript inventory and CLI
- [x] 4 · Vue source mapping
- [x] 5 · Experimental evaluation
- [x] 6 · Reports, explorer, docs and CI
- [x] 7 · Release preparation

Publication requires a separate maintainer decision.

## Next investigations

- Test whole-program inventories on permissioned projects with independent
  site-level annotation and a locked evaluation split.
- Measure dynamic callback propagation and conservative nested destructuring
  in a new analyzer version while retaining the current baselines.
- Evaluate publisher-specific metadata adapters on licensed samples. Keep
  unassigned and contradictory records visible.
- Keep validating packaged installations on fresh Linux, macOS and Windows
  runners. Broaden browser and assistive technology checks before a wider release.

## Semantic analysis track

- [x] Add opt-in usage, declaration diff, migration and module impact commands.
- [x] Compare five procedures, archive initial misses and measure local reuse.
- [ ] Evaluate callback overloads, promise chains and implicit framework scopes
      on new samples with independent reviewers.
- [ ] Compare component-level invalidation with TypeScript builder programs
      on larger edits, including tsconfig changes.
- [ ] Establish a shared oracle before any quantitative comparison with Jelly
      or Vue Language Tools.
