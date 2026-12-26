# Phase 4 · Vue

Added a source projection to the existing checker instead of treating generated
render helpers as user code. The first projection misclassified a malformed
attribute as a call and treated reading a computed value as a library access.
Added regression tests, excluded invalid expressions and limited factory-result
uncertainty to calls. Verified scoped shadowing and source coordinates across
CRLF, a supplementary Unicode character and escaped template operators.
