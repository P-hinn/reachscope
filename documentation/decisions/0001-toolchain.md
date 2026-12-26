# ADR 1 · Local toolchain and compatibility

Accepted 2026-12-26. Registry manifests were checked before implementation. The
local [Node release](https://nodejs.org/en/about/previous-releases) reports Lithium,
26.15.1 LTS. Use the 26.x line, pnpm 12.31.0 and Turbo 2.11.17. A local
[node:sqlite](https://nodejs.org/api/sqlite.html) query returned SQLite 3.54.1.
This removes the need to compile a native database add-on.

- TypeScript 6.0.3 provides the in-process [Compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API).
  [typescript-eslint](https://typescript-eslint.io/users/dependency-versions/) 8.77.0
  declares TypeScript >=4.8.4 and <6.1.0, with ESLint 10 support. Registry latest
  TypeScript 7.1.2 falls outside this range. Revisit as a separate compatibility change.
- Zod 4.6.7 generates JSON Schema. Ajv checks the exported draft. Cross-field
  provenance coverage is an additional application-level constraint.
- Vitest 5.1.2 accepts Node 26 and Vite 8.4.6. Commander 15.1.0 needs Node >=22.12.
  Vue, compiler-sfc and compiler-dom share 3.5.48. The Vue plugin 6.1.2 and
  Tailwind Vite plugin 4.3.5 both declare Vite 8 support. VitePress 1.6.4 uses
  its own Vite 5 dependency. Keep the docs build isolated.
- Use ES2022 as the common emit target and ES2024 library declarations.
  The VitePress build's esbuild version warned about an ES2024 target inherited
  from the root configuration. All 28 emitted Node JavaScript modules remained
  byte-identical after lowering the target. Node 26 remains required for SQLite
  and for the TypeScript scripts.
- Require strict peers and a frozen lockfile for CI. Engine and peer checks are
  preliminary. Each workspace must also build and pass runtime tests when introduced.
