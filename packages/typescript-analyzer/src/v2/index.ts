import ts from 'typescript';
import { canonicalJson, compareText, type Location } from '@reachscope/shared';
import { semanticSchema, type Site, type Analysis } from '@reachscope/shared/semantic';
import { scan, absenceReason, missingDeclarations, standalone } from '../scan.js';
import { location, type AnalyzeOptions, type FileSet } from '../project.js';
import { unwrap } from '../resolve.js';
import { access, createTracer } from './origins.js';
export { readProject, type FileSet, type AnalyzeOptions } from '../project.js';
export type { Site, Analysis };

function adapter(file: string): Site['adapter'] {
  if (file.endsWith('.svelte')) return 'svelte';
  if (file.endsWith('.vue')) return 'vue';
  if (/\.[jt]sx$/i.test(file)) return 'react';
  if (/\.[cm]?js$/i.test(file)) return 'javascript';
  return file.endsWith('.json') ? 'manifest' : 'typescript';
}
const at = (s: Location) => JSON.stringify([s.file, s.line, s.column]);
export function semantic(files: FileSet, options: AnalyzeOptions = {}): Analysis {
  const { entries, diagnostics, project, resolver } = scan(files, options);
  const { checker, sources } = project;
  const sites: Site[] = entries.map(
    ({ file, line, column, packageName, symbol, kind, state, specifier, reason }) => ({
      file,
      line,
      column,
      packageName,
      symbol,
      kind,
      state,
      specifier,
      reason,
      adapter: adapter(file),
      code:
        state === 'UNKNOWN'
          ? 'UNRESOLVED_BINDING'
          : kind === 'type'
            ? 'TYPE_ONLY'
            : 'CHECKER_' + kind.toUpperCase(),
      quality: state === 'UNKNOWN' ? state : 'CONFIRMED_STATIC',
    }),
  );
  const byPosition = Map.groupBy(sites, at);
  const replaced = new Set<string>();
  const extra: Site[] = [];
  const { trace, key, sym, continuations, assigned, unsafe, inspectReferences } = createTracer(
    project,
    resolver,
  );
  for (const source of sources) {
    const doc = project.docs.get(source.fileName);
    if (!doc) continue;
    const document = doc;
    function visit(n: ts.Node) {
      if (
        inspectReferences &&
        (ts.isIdentifier(n) || access(n)) &&
        standalone(n) &&
        !ts.isPartOfTypeNode(n) &&
        !ts.isTypeQueryNode(n.parent)
      ) {
        const origin = trace(n);
        if (origin && (origin.code === 'IMPORT_CONTINUATION' || origin.code === 'STABLE_REQUIRE')) {
          const offset = (ts.isPropertyAccessExpression(n) ? n.name : n).getStart(source);
          const mapped = document.projection?.map(offset);
          if (!document.projection || mapped) {
            const loc = location(document.file, document.lines, mapped?.offset ?? offset);
            const id = at(loc);
            if (
              !byPosition.has(id) ||
              byPosition
                .get(id)
                ?.every(
                  (site) =>
                    site.state === 'UNKNOWN' && site.packageName === origin.binding.packageName,
                )
            ) {
              replaced.add(id);
              extra.push({
                ...loc,
                adapter: adapter(loc.file),
                packageName: origin.binding.packageName,
                specifier: origin.binding.specifier,
                symbol: origin.binding.symbol,
                state: 'REFERENCED',
                kind: 'reference',
                code: origin.code,
                quality: origin.quality,
                reason:
                  origin.code === 'STABLE_REQUIRE'
                    ? 'Reference through a CommonJS binding with no conflicting assignment.'
                    : 'Reference to a member of the fulfilled import namespace.',
              });
            }
          }
        }
      }
      if (
        ts.isCallExpression(n) ||
        ts.isNewExpression(n) ||
        ts.isJsxSelfClosingElement(n) ||
        ts.isJsxOpeningElement(n)
      ) {
        const jsx = ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n);
        const target = jsx ? n.tagName : n.expression;
        if (
          ts.isJsxNamespacedName(target) ||
          (jsx && ts.isIdentifier(target) && /^[a-z]/.test(target.text))
        ) {
          ts.forEachChild(n, visit);
          return;
        }
        const x = unwrap(target);
        const node = ts.isPropertyAccessExpression(x)
          ? x.name
          : ts.isElementAccessExpression(x)
            ? x.argumentExpression
            : x;
        const start = node.getStart(source);
        const mapping = document.projection?.map(start);
        if (!document.projection || mapping) {
          const loc = location(document.file, document.lines, mapping?.offset ?? start);
          const id = at(loc);
          const old = byPosition
            .get(id)
            ?.find((s) => s.state === 'STATIC_CALL_OBSERVED' || s.state === 'UNKNOWN' || jsx);
          if (ts.isCallExpression(n) && continuations.has(n)) {
            replaced.add(id);
            ts.forEachChild(n, visit);
            return;
          }
          const result = trace(x);
          const indirect =
            ts.isCallExpression(x) ||
            (access(x) && ts.isCallExpression(x.expression) && !resolver.load(x.expression));
          const receiver = ts.isIdentifier(x)
            ? sym(x)
            : access(x) && ts.isIdentifier(x.expression)
              ? sym(x.expression)
              : undefined;
          const mutable = ts.isIdentifier(x) && receiver && assigned.has(receiver);
          const computed =
            ts.isElementAccessExpression(x) && key(x.argumentExpression) === undefined;
          const unresolved =
            access(x) &&
            ts.isIdentifier(x.expression) &&
            !checker.getSymbolAtLocation(x.expression) &&
            !['JSON', 'Object', 'Math', 'Array', 'Promise', 'console'].includes(x.expression.text);
          if (
            result &&
            (!old ||
              result.quality !== 'CONFIRMED_STATIC' ||
              (old.state === 'UNKNOWN' &&
                (!mapping || old.packageName === result.binding.packageName)) ||
              jsx)
          ) {
            const { quality, code } = result;
            replaced.add(id);
            for (const binding of [result.binding, ...(result.alternatives ?? [])])
              extra.push({
                ...loc,
                adapter: adapter(loc.file),
                packageName: binding.packageName,
                symbol: binding.symbol,
                specifier: binding.specifier,
                state:
                  quality !== 'CONFIRMED_STATIC'
                    ? 'UNKNOWN'
                    : jsx
                      ? 'REFERENCED'
                      : 'STATIC_CALL_OBSERVED',
                kind: jsx ? 'component' : ts.isNewExpression(n) ? 'construct' : 'call',
                quality,
                code: jsx && quality === 'CONFIRMED_STATIC' ? 'JSX_BINDING' : code,
                reason:
                  jsx && quality === 'CONFIRMED_STATIC'
                    ? 'JSX tag resolves to an imported binding.'
                    : code === 'STABLE_REQUIRE'
                      ? 'A CommonJS binding has one initializer and no conflicting assignment.'
                      : code === 'IMPORT_CONTINUATION'
                        ? 'The fulfillment callback receives the namespace of a literal dynamic import.'
                        : code === 'OPAQUE_OVERRIDE'
                          ? 'A later spread or computed property can replace the selected member.'
                          : code === 'WRITE_OR_ESCAPE'
                            ? 'A write or escape invalidates the literal origin.'
                            : quality === 'CONFIRMED_STATIC'
                              ? 'Resolved through local bindings with no detected conflicting writes.'
                              : 'A local call supplies this parameter. Other callers may exist.',
              });
          } else if (
            !old &&
            !result &&
            (mutable ||
              indirect ||
              unresolved ||
              computed ||
              (access(x) && receiver && unsafe.has(receiver)))
          ) {
            extra.push({
              ...loc,
              adapter: adapter(loc.file),
              packageName: 'UNKNOWN',
              symbol: ts.isPropertyAccessExpression(x) ? x.name.text : 'UNKNOWN',
              state: 'UNKNOWN',
              kind: 'dynamic',
              quality: 'UNKNOWN',
              code: computed
                ? 'DYNAMIC_KEY'
                : mutable
                  ? 'MUTABLE_CALLEE'
                  : indirect
                    ? 'INDIRECT_RESULT'
                    : 'UNRESOLVED_RECEIVER',
              reason: 'The callable receiver has no unique verified origin.',
            });
          }
        }
      }
      ts.forEachChild(n, visit);
    }
    visit(source);
  }
  const all = sites
    .filter((s) => !replaced.has(at(s)) || ['IMPORTED', 'DEPENDENCY_DECLARED'].includes(s.state))
    .concat(extra);
  return semanticSchema.parse({ schemaVersion: 2, diagnostics, sites: finalizeSites(all) });
}

/** Reconcile coverage after tracing or merging disjoint groups, preserving source order. */
export function finalizeSites(input: readonly Site[]): Site[] {
  const sites = input.filter((s) => s.state !== 'NOT_OBSERVED');
  for (const d of missingDeclarations(sites))
    sites.push({
      ...d,
      state: 'NOT_OBSERVED',
      kind: 'absence',
      code: 'NO_VALUE_EVIDENCE',
      reason: absenceReason,
      quality: 'NOT_OBSERVED',
    });
  sites.sort(
    (a, b) =>
      compareText(a.file, b.file) ||
      a.line - b.line ||
      a.column - b.column ||
      compareText(canonicalJson(a), canonicalJson(b)),
  );
  // Only sites sharing the same position can be duplicates. Avoid serializing
  // a complete copy of every observation in the common single-site case.
  return sites.filter((s, i) => {
    const prior = sites[i - 1];
    return (
      !prior ||
      prior.file !== s.file ||
      prior.line !== s.line ||
      prior.column !== s.column ||
      canonicalJson(prior) !== canonicalJson(s)
    );
  });
}
export * from './evolution.js';
export { components } from './components.js';
