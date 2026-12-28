import { isBuiltin } from 'node:module';
import { posix } from 'node:path';
import ts from 'typescript';
import type { Analysis, Site } from '@reachscope/shared/semantic';
import { createResolver } from '../resolve.js';
import { createProject, packageOf, point, type AnalyzeOptions, type FileSet } from '../project.js';

import type { ApiChange, DetailedApiChange } from './surface.js';
export { compareApi, type ApiChange, type DetailedApiChange } from './surface.js';

/** Resolve an npm alias without losing the subpath of the imported entry. */
function entryPoint(site: Site): string {
  const name = site.specifier && packageOf(site.specifier);
  return name && site.specifier
    ? site.packageName + site.specifier.slice(name.length)
    : site.packageName;
}
function ambiguous(site: Site) {
  return (
    site.state === 'UNKNOWN' ||
    (site.symbol === '*' &&
      site.kind !== 'import' &&
      site.kind !== 'declaration' &&
      site.kind !== 'absence')
  );
}

/** A package query includes all its entries. A subpath query targets just that entry. */
export function selectUsage(analysis: Analysis, entry: string, symbol?: string) {
  const sites: Site[] = [],
    unresolved: Site[] = [];
  for (const s of analysis.sites) {
    if (s.packageName === 'UNKNOWN') unresolved.push(s);
    else if (
      (s.packageName === entry ||
        entryPoint(s) === entry ||
        (s.specifier === 'UNKNOWN' && s.packageName === packageOf(entry))) &&
      (!symbol || s.symbol === symbol || s.symbol.startsWith(symbol + '.') || ambiguous(s))
    )
      sites.push(s);
  }
  return { sites, unresolved };
}

type ReviewQuality = Exclude<Site['quality'], 'PROBABLE'>;
interface Assessment {
  sites: Site[];
  quality: ReviewQuality;
  action: string;
  basis?: 'TYPE_ONLY_EVIDENCE';
}
export function review<C extends DetailedApiChange>(
  packageName: string,
  changes: readonly C[],
  analysis: Analysis,
): (C & Assessment)[];
export function review(
  packageName: string,
  changes: readonly ApiChange[],
  analysis: Analysis,
): (ApiChange & Assessment)[];
export function review(
  packageName: string,
  changes: readonly DetailedApiChange[],
  analysis: Analysis,
) {
  // A declaration file describes exactly one entry point. Index each site
  // once and include uncertain evidence for every change at that entry.
  const relevant = new Set(changes.map((c) => c.symbol));
  const common: number[] = [];
  const hits = new Map<string, number[]>();
  let unknown = analysis.diagnostics.length > 0;
  analysis.sites.forEach((s, i) => {
    if (s.packageName === 'UNKNOWN') unknown = true;
    if (
      entryPoint(s) !== packageName &&
      !(s.specifier === 'UNKNOWN' && s.packageName === packageOf(packageName))
    )
      return;
    if (ambiguous(s)) {
      common.push(i);
      return;
    }
    let name = s.symbol;
    while (name) {
      if (relevant.has(name)) {
        const bucket = hits.get(name) ?? [];
        bucket.push(i);
        hits.set(name, bucket);
      }
      const dot = name.lastIndexOf('.');
      if (dot < 0) break;
      name = name.slice(0, dot);
    }
  });
  const evidence = new Map<string, { sites: Site[]; quality: ReviewQuality }>();
  function find(symbol: string) {
    const cached = evidence.get(symbol);
    if (cached) return cached;
    const indexes = hits.get(symbol) ?? [];
    const ordered = common.length ? [...common, ...indexes].sort((a, b) => a - b) : indexes;
    const sites = ordered.flatMap((i) => analysis.sites[i] ?? []);
    const quality: ReviewQuality = sites.some(
      (s) =>
        (s.symbol !== '*' || (symbol === 'export=' && s.state === 'STATIC_CALL_OBSERVED')) &&
        s.quality === 'CONFIRMED_STATIC',
    )
      ? 'CONFIRMED_STATIC'
      : sites.length
        ? 'POSSIBLE'
        : unknown
          ? 'UNKNOWN'
          : 'NOT_OBSERVED';
    const result = { sites, quality };
    evidence.set(symbol, result);
    return result;
  }
  return changes.map((change) => {
    const { sites, quality } = find(change.symbol);
    const code =
      change.valueChange && !change.valueChange.shapeAlsoChanged
        ? change.valueChange.code
        : change.code;
    // A type-only import can keep its binding when the value disappears.
    // Keep the row and its sites. A separate type-shape change remains actionable.
    const typeOnly =
      code === 'VALUE_EXPORT_REMOVED' &&
      !unknown &&
      sites.length > 0 &&
      sites.every(
        (site) =>
          site.kind === 'type' && site.quality === 'CONFIRMED_STATIC' && site.symbol !== '*',
      );
    const action =
      typeOnly || code === 'ADDED_EXPORT' || code === 'VALUE_EXPORT_ADDED'
        ? 'INFORMATION'
        : code === 'REMOVED_EXPORT' || code === 'VALUE_EXPORT_REMOVED'
          ? 'REPLACE_OR_REMOVE'
          : 'REVIEW_TYPES_AND_CALLERS';
    return {
      ...change,
      quality,
      action,
      sites,
      ...(typeOnly ? { basis: 'TYPE_ONLY_EVIDENCE' as const } : {}),
    };
  });
}

/** First hop is symbol-filtered. Further consumers may depend on the module indirectly. */
export function impact(
  files: FileSet,
  module: string,
  symbol?: string,
  options: AnalyzeOptions = {},
) {
  return analyzeImpact(files, module, symbol, options).rows;
}

/** Impact with parser, configuration and module diagnostics for CLI and CI. */
export function analyzeImpact(
  files: FileSet,
  module: string,
  symbol?: string,
  options: AnalyzeOptions = {},
) {
  module = posix.normalize(module.replaceAll('\\', '/'));
  options.progress?.('Resolving modules and scopes');
  const p = createProject(files, options);
  options.progress?.('Tracing module consumers');
  const resolver = createResolver(p);
  const edges = new Map<
    string,
    { file: string; line: number; column: number; names: string[] }[]
  >();
  if (![...p.docs.values()].some((d) => d.file === module))
    throw new Error('Module not found in source root: ' + module);
  for (const source of p.sources) {
    const doc = p.docs.get(source.fileName);
    if (!doc) continue;
    function edge(n: ts.Node) {
      if (!doc) return;
      const spec =
        ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
          ? n.moduleSpecifier
          : ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)
            ? n.moduleReference.expression
            : ts.isCallExpression(n) && resolver.load(n)
              ? n.arguments[0]
              : undefined;
      if (spec) {
        const name = resolver.literal(spec);
        const place = point(doc, spec.getStart(source));
        const target = name ? p.lookup(name, source) : undefined;
        const dest = target?.local && p.docs.get(target.local.fileName)?.file;
        if (place && dest) {
          const names: string[] = [];
          if (ts.isImportDeclaration(n)) {
            const clause = n.importClause;
            if (clause?.name) names.push('default');
            const bindings = clause?.namedBindings;
            if (bindings && ts.isNamedImports(bindings))
              for (const e of bindings.elements) names.push((e.propertyName ?? e.name).text);
            if (bindings && ts.isNamespaceImport(bindings)) names.push('*');
          } else if (
            ts.isExportDeclaration(n) &&
            n.exportClause &&
            ts.isNamedExports(n.exportClause)
          ) {
            for (const e of n.exportClause.elements) names.push((e.propertyName ?? e.name).text);
          } else names.push('*');
          const list = edges.get(dest) ?? [];
          list.push({ file: place.file, line: place.line, column: place.column, names });
          edges.set(dest, list);
        } else if (
          place &&
          !target?.external &&
          !target?.local &&
          !target?.conflict &&
          !(name && isBuiltin(name))
        ) {
          p.diagnostics.push({
            file: place.file,
            line: place.line,
            column: place.column,
            code: name ? 'UNRESOLVED_MODULE' : 'DYNAMIC_MODULE',
            message: name
              ? 'No local source for ' + name
              : 'Module specifier could not be resolved statically.',
          });
        }
      }
      ts.forEachChild(n, edge);
    }
    edge(source);
  }
  if (symbol)
    edges
      .get(module)
      ?.sort((a, b) => Number(b.names.includes(symbol)) - Number(a.names.includes(symbol)));
  const paths = [[module]],
    seen = new Set([module]);
  const results = [];
  for (const path of paths) {
    for (const e of edges.get(path.at(-1) ?? module) ?? []) {
      if (seen.has(e.file)) continue;
      const first = path.length === 1;
      if (first && symbol && !e.names.includes('*') && !e.names.includes(symbol)) continue;
      const direct = first && (!symbol || e.names.includes(symbol));
      const route = [...path, e.file];
      seen.add(e.file);
      paths.push(route);
      results.push({
        ...e,
        path: route,
        quality: direct ? 'CONFIRMED_STATIC' : 'POSSIBLE',
        code: direct ? 'DIRECT_IMPORT' : 'MODULE_DEPENDENCY',
      });
    }
  }
  return { rows: results, diagnostics: p.diagnostics };
}
