# @reachscope/shared

Versioned Zod contracts and JSON utilities. Use `advisorySchema.parse(input)` and
`inventorySchema.parse(input)` at trust boundaries. Public locations are one-based.
`leafPaths` enumerates JSON Pointer paths and `canonicalJson` orders object keys.
The generated JSON schemas cover structure. Application validation additionally
checks exact field provenance coverage.
