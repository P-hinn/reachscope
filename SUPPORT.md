# Getting help with ReachScope

For a security defect, credential exposure or private report, follow
[SECURITY.md](SECURITY.md). Keep sensitive information out of public issues.

## Start with a local check

From a built checkout, run `pnpm reachscope doctor --offline`. In the offline
kit, use `node reachscope.mjs doctor --offline`. The result identifies the
runtime and whether a database or the bundled sample is in use. Remove local
paths before sharing any output.

| Symptom                         | First check                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An advisory is missing          | Check the selected database and its coverage with `db stats`. The sample contains four advisory IDs.                                                   |
| An import is missing            | Review diagnostics, exclusions, tsconfig paths and the scan root. Select the monorepo root for sibling packages.                                       |
| A function is UNKNOWN           | Check each affected block in the source record. A publisher may supply no function list.                                                               |
| A template location looks wrong | Reduce the component to the relevant script and template. Retain the original line breaks and any character references.                                |
| An output file already exists   | Choose a new output path. ReachScope refuses to overwrite a report.                                                                                    |
| An offline install fails        | A source build needs cached packages and registry metadata. A prebuilt [offline kit](documentation/release/OFFLINE.md) needs only Node 26 for the CLI. |

Read the [first scan guide](apps/docs/guide/start.md), [CLI reference](apps/docs/reference/cli.md)
and [analysis limits](apps/docs/reference/analysis.md).

## Ask a question or report a bug

Search [existing issues](https://github.com/P-hinn/reachscope/issues) for the
symptom or public advisory ID. If the problem is new, [choose an issue
template](https://github.com/P-hinn/reachscope/issues/new/choose). For a usage
question, open a blank issue with a concise title.

Include the ReachScope version or commit, operating system, Node version and a
minimal example using invented package names or a public advisory ID. Describe
the expected and observed behavior. Keep the example small enough to inspect
without installing dependencies. Omit complete inventories, secrets, customer
data and unpublished vulnerability details. There is no guaranteed response time.
