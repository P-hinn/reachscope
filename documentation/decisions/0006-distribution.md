# ADR 6 · Validate the installed packages offline

A workspace build can hide missing assets and undeclared links. Pack each of the
eight Node libraries and the CLI with the workspace package manager. Inspect the
resulting file lists, exports and dependency versions. Prepare an isolated
consumer that resolves the ReachScope scope exclusively to those local files.
Install from the local pnpm store with scripts disabled, test the actual CLI bin
and compile an external strict ESM consumer. The distribution includes the
resulting installer files so a reviewer can reproduce the setup without a
registry entry for ReachScope.

An empty metadata cache caused the package manager to reject an offline
install despite all package files being available locally. A frozen workspace
install alone did not populate the mirror used to resolve the temporary
consumer manifest on clean CI runners. Restrict explicit metadata preparation
to that resolution step. Check registry integrity values against the workspace
lock before installing. Keep both installation tests frozen and offline.
Resolve the workspace store once and pass it to the isolated installs. A
temporary directory on another drive can otherwise select a different store.
The Node-only kit contains an already verified production installation.
The builder retains package notices, omits package-manager state and checks
the extracted tree without package-manager shims. This separates the build
machine's cache requirements from offline use.

The browser artifact needs no installation. It includes notices separately from
the programming license. The database sample retains its attribution both in
the package and the generated distribution. Checksums are local integrity records.
They do not prove who produced a build. Publication and signing remain independent
maintainer decisions.

## Reproducible offline kit

One macOS comparison yielded identical file contents and 1,849 different
timestamps and extended metadata entries. The default compressed tar also
included a current time in the gzip header. Normalizing the stage and using
system ustar writers removed that variance locally. A cross-platform comparison
still found different octal encodings, owners and splits for a long path.

Write a bounded subset of the [ustar format](https://www.gnu.org/software/tar/manual/html_node/Standard.html)
for regular files and directories. Reject links and paths that would need
extended headers. Sort names, encode normalized permissions, zero owner IDs
and timestamps, and leave the staging tree untouched. Stream the blocks
through Node gzip and set the OS field to the unspecified value defined in
[RFC 1952, section 2.3.1](https://www.rfc-editor.org/rfc/rfc1952.html#section-2.3.1).
Keep the system reader independent and verify the extracted kit with Node
in a fresh directory. The macOS and Linux arm64 builds produced identical
bytes under the pinned toolchain. Recheck after changes to Node, zlib or pnpm.
