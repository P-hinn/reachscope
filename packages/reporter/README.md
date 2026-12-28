# @reachscope/reporter

`renderTerminal(inventoryOrReport, color?)` returns a human-readable report.
`clean(value)` removes terminal control characters from untrusted single-line text.

`renderHtml(inventoryOrReport)`, `renderSummary(data, title?)` and
`renderBenchmark(result)` return complete script-free HTML documents with escaped
text and a restrictive content security policy. Treat reports as potentially
sensitive. Machine consumers should read the validated inventory or assessment
directly. The library never writes files.

`semanticHtml(title, columns, rows, notes)` renders a standalone v2 table
with escaped cells and diagnostic notes. The format version belongs to the
document header. A title or cell containing a version label stays unchanged.
