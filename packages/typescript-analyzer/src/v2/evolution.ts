import ts from 'typescript';
import { canonicalJson, compareText } from '@reachscope/shared';
import type { Analysis, Site } from '@reachscope/shared/semantic';
import { createResolver } from '../resolve.js';
import { createProject, location, type AnalyzeOptions, type FileSet } from '../project.js';

const print = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
function surface(source: string) {
  const p = createProject({ 'api.d.ts': source }, {});
  const file = p.program.getSourceFile('/project/api.d.ts');
  if (!file || p.program.getSyntacticDiagnostics(file).length)
    throw new Error('Invalid declaration syntax');
  const mod = p.checker.getSymbolAtLocation(file);
  if (!mod) throw new Error('Expected an external declaration module with exports');
  const show = (node: ts.Node) => print.printNode(ts.EmitHint.Unspecified, node, file);
  for (const line of file.statements)
    if (ts.isExportDeclaration(line) && line.moduleSpecifier)
      throw new Error('External re-exports require a self-contained declaration file');
  return new Map(
    p.checker.getExportsOfModule(mod).map((s) => {
      const target = s.flags & ts.SymbolFlags.Alias ? p.checker.getAliasedSymbol(s) : s;
      const declarations = target.declarations;
      if (!declarations?.length) throw new Error('Unresolved declaration for ' + s.name);
      const signatures = declarations.map((d) => {
        const fn =
          ts.isVariableDeclaration(d) && d.type && ts.isFunctionTypeNode(d.type) ? d.type : d;
        if (!ts.isFunctionDeclaration(fn) && !ts.isFunctionTypeNode(fn)) return { shape: show(d) };
        return {
          generics: fn.typeParameters?.map(show) ?? [],
          parameters: fn.parameters.map((param) => ({
            rest: !!param.dotDotDotToken,
            optional: !!param.questionToken,
            type: param.type ? show(param.type) : 'UNKNOWN',
          })),
          returns: fn.type ? show(fn.type) : 'UNKNOWN',
        };
      });
      return [s.name, signatures] as const;
    }),
  );
}
type ChangeCode =
  | 'REMOVED_EXPORT'
  | 'ADDED_EXPORT'
  | 'OVERLOADS_CHANGED'
  | 'PARAMETERS_CHANGED'
  | 'RETURN_CHANGED'
  | 'GENERICS_CHANGED'
  | 'SHAPE_CHANGED';
export function compareApi(before: string, after: string) {
  const old = surface(before),
    next = surface(after);
  return [...new Set([...old.keys(), ...next.keys()])].sort(compareText).flatMap((symbol) => {
    const a = old.get(symbol),
      b = next.get(symbol);
    const codes = new Set<ChangeCode>();
    if (!a) codes.add('ADDED_EXPORT');
    else if (!b) codes.add('REMOVED_EXPORT');
    else {
      if (a.length !== b.length) codes.add('OVERLOADS_CHANGED');
      a.forEach((v, i) => {
        const w = b[i];
        if (!w) return;
        if ('shape' in v || 'shape' in w) {
          if (canonicalJson(v) !== canonicalJson(w)) codes.add('SHAPE_CHANGED');
          return;
        }
        if (canonicalJson(v.parameters) !== canonicalJson(w.parameters))
          codes.add('PARAMETERS_CHANGED');
        if (canonicalJson(v.generics) !== canonicalJson(w.generics)) codes.add('GENERICS_CHANGED');
        if (v.returns !== w.returns) codes.add('RETURN_CHANGED');
      });
    }
    return [...codes].map((code) => ({ symbol, code, before: a ?? null, after: b ?? null }));
  });
}
export function review(
  packageName: string,
  changes: ReturnType<typeof compareApi>,
  analysis: Analysis,
) {
  return changes.map((change) => {
    const sites = analysis.sites.filter(
      (s) =>
        s.packageName === packageName &&
        s.specifier === packageName &&
        (s.symbol === change.symbol ||
          s.symbol.startsWith(change.symbol + '.') ||
          s.state === 'UNKNOWN' ||
          (s.symbol === '*' &&
            s.kind !== 'import' &&
            s.kind !== 'declaration' &&
            s.kind !== 'absence')),
    );
    const unknown =
      analysis.diagnostics.length || analysis.sites.some((s) => s.packageName === 'UNKNOWN');
    const quality: Site['quality'] = sites.some(
      (s) => s.symbol !== '*' && s.quality === 'CONFIRMED_STATIC',
    )
      ? 'CONFIRMED_STATIC'
      : sites.length
        ? 'POSSIBLE'
        : unknown
          ? 'UNKNOWN'
          : 'NOT_OBSERVED';
    const action =
      change.code === 'ADDED_EXPORT'
        ? 'INFORMATION'
        : change.code === 'REMOVED_EXPORT'
          ? 'REPLACE_OR_REMOVE'
          : 'REVIEW_TYPES_AND_CALLERS';
    return { ...change, quality, action, sites };
  });
}

/** First hop is symbol-filtered. Further consumers may depend on the module indirectly. */
export function impact(
  files: FileSet,
  module: string,
  symbol?: string,
  options: AnalyzeOptions = {},
) {
  const p = createProject(files, options);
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
          : ts.isCallExpression(n) && resolver.load(n)
            ? n.arguments[0]
            : undefined;
      if (spec && ts.isStringLiteralLike(spec)) {
        const target = p.lookup(spec.text, source).local;
        const dest = target && p.docs.get(target.fileName)?.file;
        if (dest) {
          const names: string[] = [];
          if (ts.isImportDeclaration(n)) {
            const clause = n.importClause;
            if (clause?.name) names.push('default');
            const bindings = clause?.namedBindings;
            if (bindings && ts.isNamedImports(bindings))
              names.push(...bindings.elements.map((e) => (e.propertyName ?? e.name).text));
            if (bindings && ts.isNamespaceImport(bindings)) names.push('*');
          } else if (
            ts.isExportDeclaration(n) &&
            n.exportClause &&
            ts.isNamedExports(n.exportClause)
          )
            names.push(...n.exportClause.elements.map((e) => (e.propertyName ?? e.name).text));
          const list = edges.get(dest) ?? [];
          const offset = spec.getStart(source);
          list.push({
            ...location(doc.file, doc.lines, doc.projection?.map(offset)?.offset ?? offset),
            names,
          });
          edges.set(dest, list);
        }
      }
      ts.forEachChild(n, edge);
    }
    edge(source);
  }
  const paths = [[module]],
    seen = new Set([module]);
  const results = [];
  for (const path of paths) {
    for (const e of edges.get(path.at(-1) ?? module) ?? []) {
      if (seen.has(e.file)) continue;
      const first = path.length === 1;
      if (first && symbol && e.names.length && !e.names.includes('*') && !e.names.includes(symbol))
        continue;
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
  return results;
}
