# Data licenses and reuse

The Apache-2.0 code license is separate from upstream data rights. This repository
includes a small, selected snapshot from the [GitHub Advisory Database](https://github.com/github/advisory-database)
contributors, obtained through [OSV.dev](https://google.github.io/osv.dev/data/)
on 2026-12-26. These records retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
under the [upstream license](https://github.com/github/advisory-database/blob/main/LICENSE.md).
Preserve credit, source and license links, and indicate your changes when reusing
this material. No endorsement is implied. Linked third-party content is outside this grant.

| OSV record                                                              | Upstream source                                                                                                                                 |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [GHSA-35jh-r3h4-6jhm](https://api.osv.dev/v1/vulns/GHSA-35jh-r3h4-6jhm) | [GitHub](https://github.com/github/advisory-database/blob/main/advisories/github-reviewed/2021/05/GHSA-35jh-r3h4-6jhm/GHSA-35jh-r3h4-6jhm.json) |
| [GHSA-xvch-5gv4-984h](https://api.osv.dev/v1/vulns/GHSA-xvch-5gv4-984h) | [GitHub](https://github.com/github/advisory-database/blob/main/advisories/github-reviewed/2022/03/GHSA-xvch-5gv4-984h/GHSA-xvch-5gv4-984h.json) |
| [GHSA-p6mc-m468-83gw](https://api.osv.dev/v1/vulns/GHSA-p6mc-m468-83gw) | [GitHub](https://github.com/github/advisory-database/blob/main/advisories/github-reviewed/2020/07/GHSA-p6mc-m468-83gw/GHSA-p6mc-m468-83gw.json) |
| [GHSA-952p-6rrq-rcjv](https://api.osv.dev/v1/vulns/GHSA-952p-6rrq-rcjv) | [GitHub](https://github.com/github/advisory-database/blob/main/advisories/github-reviewed/2024/05/GHSA-952p-6rrq-rcjv/GHSA-952p-6rrq-rcjv.json) |

ReachScope projected selected OSV fields into `fixtures/osv`, omitted narrative
details and most non-npm fields, retained affected indices, and normalized the npm
blocks into `advisories/v1.json`. Run `pnpm seed` offline after installation to
rebuild that snapshot. There are four advisory IDs, eleven package names and
thirteen pairs. Coverage is intentionally small. An empty result is inconclusive.

Other data supplied by a user may have different rights. OSV is an interchange
format. Check the original producer and include their attribution. `UNKNOWN`
provides no license grant. The schemas and original synthetic test code are
provided under Apache-2.0.

The explorer screenshot in the repository README shows two titles
and identifiers from the same credited sample. ReachScope added the project
counts, layout and display labels. The upstream attribution also applies to the
advisory text visible in that image.
