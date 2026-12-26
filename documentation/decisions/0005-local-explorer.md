# ADR 5 · Keep local reports portable

A scan may contain sensitive file names, dependency names and selected symbols.
Use plain escaped HTML for a single report. Use a separate self-contained
explorer for filtering, provenance and research. Production builds inline the
module and styles, embed local fonts and notices, and limit script execution
to the generated hash. The page disallows network connections.

The explorer reads a chosen JSON file into memory with a size limit and
validates each supported shape using the same contracts as the CLI. Imported
inventories cannot acquire unrelated sample advisories through an implicit join.
Only a theme preference is persisted. Reopening the file restores the examples.
Raw OSV records must go through the importer before browsing. Larger datasets
need a separate design for pagination and bounded validation.

VitePress builds the English guide independently. Its navigation needs an HTTP
origin. The explorer works on a local file URL without the documentation site.
