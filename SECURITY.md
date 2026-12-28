# Security policy

ReachScope is an experimental local tool. There is no published stable release
or supported long-term branch yet. Please identify the exact revision or local
package version when reporting a problem.

## Report privately

For a security defect in ReachScope, use **Report a vulnerability** in the
repository's Security tab if private reporting is enabled. Otherwise ask a
maintainer for a private channel without disclosing the issue publicly. No
dedicated reporting email or response deadline has been established.

Provide the affected component, Node version, operating system, observed impact
and a minimal harmless reproduction. Remove access tokens, customer data and
private source. Do not send a complete project, raw project report or executable
payload. A correction to an existing public advisory should also reach its original
publisher. Use the public advisory ID when discussing non-sensitive metadata.

## Local boundaries

- Run ReachScope from a trusted checkout or inspected distribution. Pass the
  project under review as a path. Avoid using an untrusted project as the
  working directory because a local JSON configuration can select data paths
  and exclusions.
- Scans use a static compiler host and do not load target plugins, run package
  scripts, install target dependencies or send source to a service. They skip
  symlink entries and common generated directories. An explicit output path
  creates a new file.
- Treat files, paths, metadata, report text and database contents as untrusted.
  Parsing a large or pathological input can use substantial CPU or memory.
  Use an isolated environment with resource limits for unfamiliar inputs.
  A read-only analyzer is not an operating system sandbox.
- Scan and database reads are local. Only an explicit OSV ID lookup through
  `db update --osv ID` or `db build --osv ID` uses the advisory API.
  Use `--offline` to block both. Workspace installation and the
  optional Chromium installation can download dependencies.
- Keep project reports and application names private. The explorer reads chosen
  JSON files in memory. It never uploads them. The standalone HTML report
  contains the evidence as plain document content.
- Back up an existing SQLite file before migration. Run `db validate` on the
  complete database. A scoped report checks the selected payloads. Digests
  detect changes relative to stored values and cannot authenticate a publisher.

## Interpretation

ReachScope inventories visible bindings and reports already published data.
Version overlap concerns a manifest declaration. Static evidence, unseen calls,
withdrawal, conflicting metadata and unknown functions never decide whether a
particular application is safe. Continue reviewing the original advisory,
installed versions, build configuration and runtime behavior.
