# Preparing a local release

The following procedure creates local review artifacts only. There is no publishing
script, automatic upload, deployment or tag creation. The packages use ESM and
target Node 26. The workspace root, explorer and docs remain private packages.

## Verify the source

1. Use a fresh checkout with the Node version from `.node-version` and pnpm from
   `package.json`. Run `pnpm install --frozen-lockfile` and verify the working tree.
2. Run `pnpm schema` and `pnpm seed`. Review changes to generated files against the
   Zod contracts, sample attribution and source fields. An unchanged release
   should produce identical files.
3. Run `pnpm check` and `pnpm build`. Replay archived predictions with
   `pnpm research:verify` and `pnpm research:v2:verify`. Check the live code with
   `pnpm research:v3:verify` and `pnpm research:v3:stress`. Review the initial
   results alongside the later measurements. Timing and memory vary by run.
4. With the Chromium runtime available, run `pnpm test:explorer`. Check light
   and dark themes, keyboard behavior and narrow screens manually as well.
   CI defines Linux, macOS and Windows jobs. Record only observed results.
5. Check every package version and the CLI version, changelog, license boundaries
   and noteworthy limitations. Do not include any private project reports.

## Build and inspect

A frozen workspace installation can leave pnpm's registry metadata cache
incomplete. On a new build machine, run the following command once with
registry access. CI uses this mode on a clean runner.

```sh
pnpm release:verify --prepare-metadata
```

Only the temporary consumer lockfile resolution can request missing registry
metadata. All ReachScope packages resolve to locally built tarballs. The
consumer and production installs stay offline, frozen and script-disabled.
Both reuse the store reported by `pnpm store path` in the workspace, including
when the temporary directory resides on another drive.
When the cache is ready, use either command offline.

```sh
pnpm release:pack
pnpm release:verify
```

The second command includes the first command's packaging checks. The pnpm
executable is inherited from the workspace. Each package is packed in an isolated
directory. The script checks exact dependencies, relative export targets, types,
README and license files. Only expected modules, data and notices may appear.
Remove stale build products in a disposable checkout if the file list differs.

For a complete report comparison, add the following option. It also works
with `--prepare-metadata` on a fresh machine.

```sh
pnpm release:verify --compare-reports
```

This runs 30 command variants with terminal, JSON and HTML output in both
the workspace and the newly extracted kit. It alternates stdout and exclusive
file output in a temporary directory, checks the expected status (including
3 on deliberate migration tasks), compares bytes, parses JSON and checks
static HTML. The examples must retain their file contents and modification
times. A matching result establishes packaging parity. Use the independent
fixture expectations and compiler checks to assess analysis quality.

The script prepares a separate consumer manifest and local tarball overrides.
It seeds resolution from the workspace lockfile, checks registry integrity
values against the workspace and rejects unresolved workspace links.
The check imports all nine packages and type checks the consumer and the
TypeScript examples from the package and semantic guides in strict mode.
It runs the executable, builds a SQLite file, processes the Vue example,
checks a subpath migration and an indirect type change, and compares both
benchmark reports to the archive. It never installs example dependencies.
If pnpm reports `ERR_PNPM_NO_OFFLINE_META`, repeat the preparation step on a
connected build machine. Leave package-manager policies enabled. Using the
finished offline kit requires no registry metadata.

`artifacts/release/<version>` contains nine tarballs, a consumer manifest with a
lockfile and workspace overrides, the standalone explorer, code and data licenses,
[local installation instructions](INSTALL.md) and unsigned SHA-256 checksums.
The [offline kit](OFFLINE.md) is a separate tar.gz file in the same directory.
A second frozen, script-disabled production install uses the hoisted linker.
The script copies only runtime package directories, rejects symbolic links
and native add-ons, indexes the included license notices, and adds a Node
launcher and the offline explorer. Both release commands use the system
`tar` program to extract the completed gzip-compressed ustar archive into
another fresh directory and verify the launcher, Vue analysis and a
benchmark with Node alone.

The kit builder sorts paths, writes normalized modes and timestamps in
the archive, omits host metadata and uses Node gzip compression. It
preserves the launcher and declared binaries as executable on POSIX.
Paths must fit the ustar name field (100 bytes), optionally preceded by
a prefix of at most 155 bytes and a slash. A file with multiple hard links or a
symbolic link fails packaging. For a reproducibility check, save
`SHA256SUMS` outside the release directory, rebuild under the same toolchain
and compare both lists. A different compression library may produce a
different archive for the same extracted files. See [ADR 6](../decisions/0006-distribution.md).
Checksums alone do not authenticate the producer.

These products are ignored by Git. Validate the files against a trusted checksum
list before using them on another machine. First-time installation on a machine
with an empty store needs registry access for third-party packages.

## Separate publication decision

Before any public release, confirm rights to the chosen package scope and source
repository, verify data attribution, review all tarballs and the three-platform
checks, and agree on a private security contact. Review the public changelog,
version and release notes with maintainers. Obtain explicit authorization for each
publishing destination. A successful local build grants no publication permission.
Coordinate dependency order starting with shared contracts, then the import and
data packages and analyzers, then core, benchmark and reporter, and finally the CLI.
