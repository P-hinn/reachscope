# ReachScope offline kit

Keep this directory intact. The archive includes a preinstalled production
dependency tree. No package manager, registry cache or internet connection
is required. Use Node.js 26 LTS, tested with 26.15.1.

Open `explorer.html` directly, or run the following from the extracted directory.

```sh
node reachscope.mjs doctor --offline
node reachscope.mjs benchmark --challenge --offline
node reachscope.mjs inventory "/path/to/project" --offline
node reachscope.mjs advisories "/path/to/project" --offline --format json --output project.json
```

Use **Open JSON** in the explorer to inspect `project.json`. Reports may contain
private details. A static observation cannot prove execution or safety. The
bundled example covers four advisory IDs with no published function names
in the supported fields. Use `db update file.json --offline` to import local
records into the default database in your home directory.

The program is Apache-2.0. See `DATA-LICENSE.md` for separate advisory attribution
and `PACKAGES.md` for dependency licenses. Read the corresponding notices in
each package directory before redistributing this kit.
