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
