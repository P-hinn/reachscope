## What changed and why?

<!-- Link a related issue or research protocol when relevant. Describe user-visible behavior. -->

## Verification

<!-- List the commands, observed results and platforms actually checked. Include limitations and any skipped checks. -->

## Review checklist

<!-- Remove lines that do not apply. -->

- [ ] I ran `pnpm check` and `pnpm build`.
- [ ] For an analysis fix, I added a minimal failing example and a negative control.
- [ ] For analyzer changes, I ran `pnpm research:verify`, `pnpm research:v2:verify` and `pnpm research:v3:verify` and preserved the earlier results.
- [ ] For incremental changes, I compared full reports with `pnpm research:v3:stress`.
- [ ] For distribution changes, I ran `pnpm release:verify` and checked the extracted kit.
- [ ] For data changes, I included the published source, field provenance and reuse terms.
- [ ] For UI or report changes, I ran `pnpm test:explorer`.
- [ ] For documentation site changes, I ran `pnpm test:docs`.
- [ ] I updated the relevant documentation and changelog.
- [ ] The change contains no private scans, credentials, generated builds or unpublished security details.
