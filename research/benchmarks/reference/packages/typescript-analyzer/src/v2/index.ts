import ts from 'typescript';
import { canonicalJson, compareText, type Location } from '@reachscope/shared';
import { semanticSchema, type Site, type Analysis } from '@reachscope/shared/semantic';
import { analyzeFiles } from '../index.js';
import { createProject, location, type AnalyzeOptions, type FileSet } from '../project.js';
import { createResolver, unwrap, type Binding } from '../resolve.js';
export { readProject, type FileSet, type AnalyzeOptions } from '../project.js';
export type { Site, Analysis };

function adapter(file: string): Site['adapter'] {
  if (file.endsWith('.vue')) return 'vue';
  if (/\.[jt]sx$/i.test(file)) return 'react';
  if (/\.[cm]?js$/i.test(file)) return 'javascript';
  return file.endsWith('.json') ? 'manifest' : 'typescript';
}
const at = (s: Location) => JSON.stringify([s.file, s.line, s.column]);
const access = (n: ts.Node): n is ts.PropertyAccessExpression | ts.ElementAccessExpression =>
  ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
type Trace = { binding: Binding; code: string; quality: Site['quality'] };
export function semantic(files: FileSet, options: AnalyzeOptions = {}): Analysis {
  const base = analyzeFiles(files, options);
  const project = createProject(files, options);
  const { checker, sources } = project;
  const resolver = createResolver(project);
  const sites: Site[] = base.entries.map(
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
          : state === 'NOT_OBSERVED'
            ? 'NO_VALUE_EVIDENCE'
            : kind === 'type'
              ? 'TYPE_ONLY'
              : 'CHECKER_' + kind.toUpperCase(),
      quality: state === 'UNKNOWN' || state === 'NOT_OBSERVED' ? state : 'CONFIRMED_STATIC',
    }),
  );
  const byPosition = Map.groupBy(sites, at);
  const replaced = new Set<string>();
  const extra: Site[] = [];
  const assigned = new Set<ts.Symbol>();
  const unsafe = new Set<ts.Symbol>();
  const argumentsByParameter = new Map<ts.ParameterDeclaration, ts.Expression[]>();
  const sym = (id: ts.Identifier) =>
    ts.isShorthandPropertyAssignment(id.parent)
      ? checker.getShorthandAssignmentValueSymbol(id.parent)
      : checker.getSymbolAtLocation(id);
  function collect(n: ts.Node) {
    if (ts.isIdentifier(n)) {
      const s = sym(n);
      let cursor: ts.Node = n;
      while (access(cursor.parent) && cursor.parent.expression === cursor) cursor = cursor.parent;
      const p = cursor.parent;
      if (
        s &&
        cursor === n &&
        ts.isBinaryExpression(p) &&
        p.left === n &&
        p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        p.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      )
        assigned.add(s);
      if (
        s &&
        ((ts.isBinaryExpression(p) &&
          p.left === cursor &&
          p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
          p.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
          ts.isDeleteExpression(p) ||
          ts.isPostfixUnaryExpression(p) ||
          ts.isPrefixUnaryExpression(p) ||
          ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression !== cursor) ||
          (ts.isVariableDeclaration(p) && p.initializer === cursor && ts.isIdentifier(p.name)) ||
          ts.isReturnStatement(p))
      )
        unsafe.add(s);
    }
    if (ts.isCallExpression(n)) {
      const signature = checker.getResolvedSignature(n)?.declaration;
      if (
        signature &&
        (ts.isFunctionDeclaration(signature) ||
          ts.isArrowFunction(signature) ||
          ts.isFunctionExpression(signature))
      ) {
        signature.parameters.forEach((p, i) => {
          const a = n.arguments[i];
          if (a && !p.dotDotDotToken) {
            const list = argumentsByParameter.get(p) ?? [];
            list.push(a);
            argumentsByParameter.set(p, list);
          }
        });
      }
    }
    ts.forEachChild(n, collect);
  }
  sources.forEach(collect);
  function key(e: ts.Expression, depth = 0): string | undefined {
    if (depth > 10) return;
    const x = unwrap(e);
    if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const a = key(x.left, depth + 1),
        b = key(x.right, depth + 1);
      if (
        a !== undefined &&
        b !== undefined &&
        (ts.isStringLiteralLike(x.left) || ts.isStringLiteralLike(x.right))
      )
        return a + b;
      return;
    }
    return resolver.literal(x);
  }
  let fuel = 0;
  function trace(expr: ts.Expression, path: string[] = [], depth = 0): Trace | undefined {
    if (--fuel < 0 || depth > 24) return;
    const x = unwrap(expr, false);
    const next = (e: ts.Expression, parts = path) => trace(e, parts, depth + 1);
    if (access(x)) {
      const k = ts.isPropertyAccessExpression(x) ? x.name.text : key(x.argumentExpression);
      if (k === undefined) return;
      return next(x.expression, [k, ...path]);
    }
    if (ts.isIdentifier(x)) {
      const local = sym(x);
      if (local?.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) return;
      const s =
        local && local.flags & ts.SymbolFlags.Alias && path.length && !resolver.resolve(x)?.typeOnly
          ? checker.getAliasedSymbol(local)
          : local;
      const d = s?.valueDeclaration ?? s?.declarations?.[0];
      if (d && ts.isBindingElement(d)) {
        const parts = [...path];
        let cursor: ts.Node = d;
        while (ts.isBindingElement(cursor)) {
          if (cursor.initializer || cursor.dotDotDotToken) return;
          const name = cursor.propertyName ?? cursor.name;
          if (!ts.isIdentifier(name) && !ts.isStringLiteralLike(name)) return;
          parts.unshift(
            ts.isArrayBindingPattern(cursor.parent)
              ? String(cursor.parent.elements.indexOf(cursor))
              : name.text,
          );
          cursor = cursor.parent.parent;
        }
        if (
          ts.isVariableDeclaration(cursor) &&
          cursor.initializer &&
          cursor.parent.flags & ts.NodeFlags.Const
        )
          return next(cursor.initializer, parts);
      }
      if (
        d &&
        ts.isVariableDeclaration(d) &&
        d.initializer &&
        (d.parent.flags & ts.NodeFlags.Const ||
          (s &&
            !assigned.has(s) &&
            !unsafe.has(s) &&
            ts.isCallExpression(d.initializer) &&
            resolver.load(d.initializer) === 'require' &&
            s.declarations?.length === 1))
      ) {
        const value = next(d.initializer);
        const projection = project.docs.get(d.getSourceFile().fileName)?.projection;
        const syntheticCapture = projection && !projection.map(d.getStart());
        if (value && path.length && s && unsafe.has(s) && !syntheticCapture)
          return { ...value, quality: 'UNKNOWN', code: 'WRITE_OR_ESCAPE' };
        return value;
      }
      if (d && ts.isParameter(d)) {
        const args = argumentsByParameter.get(d) ?? [];
        if (!args.length || args.length > 24) return;
        const values = args.map((a) => next(a));
        const first = values.find((v) => v !== undefined);
        if (!first) return;
        const same = values.every(
          (v) =>
            v?.quality === 'CONFIRMED_STATIC' &&
            v.binding.packageName === first.binding.packageName &&
            v.binding.symbol === first.binding.symbol,
        );
        return {
          ...first,
          quality: same ? 'PROBABLE' : 'POSSIBLE',
          code: same ? 'OBSERVED_ARGUMENT' : 'MULTIPLE_ARGUMENTS',
        };
      }
    }
    if (ts.isObjectLiteralExpression(x) && path.length) {
      const [head, ...tail] = path;
      for (const p of [...x.properties].reverse()) {
        if (ts.isSpreadAssignment(p)) {
          const value = next(p.expression);
          if (value) return value;
          // A missing origin can also mean that a later spread overwrote the key.
          if (
            !ts.isObjectLiteralExpression(p.expression) ||
            p.expression.properties.some(
              (prop) =>
                !prop.name || ts.isComputedPropertyName(prop.name) || prop.name.text === head,
            )
          )
            return;
          continue;
        }
        const name = ts.isComputedPropertyName(p.name) ? key(p.name.expression) : p.name.text;
        if (name === undefined) return;
        if (name === head)
          return ts.isPropertyAssignment(p)
            ? next(p.initializer, tail)
            : ts.isShorthandPropertyAssignment(p)
              ? next(p.name, tail)
              : undefined;
      }
      return;
    }
    if (ts.isArrayLiteralExpression(x) && path.length) {
      const value = x.elements[Number(path[0])];
      return value && !x.elements.some(ts.isSpreadElement) ? next(value, path.slice(1)) : undefined;
    }
    const binding = resolver.resolve(x);
    if (
      !binding ||
      binding.uncertain ||
      binding.typeOnly ||
      binding.namespace ||
      binding.pendingImport ||
      binding.factoryResult
    )
      return;
    const symbol = [...(binding.symbol === '*' ? [] : [binding.symbol]), ...path].join('.') || '*';
    return {
      binding: { ...binding, symbol },
      quality: 'CONFIRMED_STATIC',
      code: path.length ? 'LITERAL_PATH' : 'VALUE_ORIGIN',
    };
  }
  for (const source of sources) {
    const doc = project.docs.get(source.fileName);
    if (!doc) continue;
    const document = doc;
    function visit(n: ts.Node) {
      if (
        ts.isCallExpression(n) ||
        ts.isNewExpression(n) ||
        ts.isJsxSelfClosingElement(n) ||
        ts.isJsxOpeningElement(n)
      ) {
        const jsx = ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n);
        const target = jsx ? n.tagName : n.expression;
        if (ts.isJsxNamespacedName(target)) return;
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
          fuel = 256;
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
            const { binding, quality, code } = result;
            replaced.add(id);
            extra.push({
              ...loc,
              adapter: adapter(loc.file),
              packageName: binding.packageName,
              symbol: binding.symbol,
              specifier: binding.specifier,
              state: jsx
                ? 'REFERENCED'
                : quality === 'CONFIRMED_STATIC'
                  ? 'STATIC_CALL_OBSERVED'
                  : 'UNKNOWN',
              kind: jsx ? 'component' : ts.isNewExpression(n) ? 'construct' : 'call',
              quality,
              code: jsx ? 'JSX_BINDING' : code,
              reason: jsx
                ? 'JSX tag resolves to an imported binding.'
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
  return semanticSchema.parse({
    schemaVersion: 2,
    diagnostics: base.diagnostics,
    sites: all
      .filter(
        (s) => s.state !== 'NOT_OBSERVED' || !extra.some((t) => t.packageName === s.packageName),
      )
      .sort(
        (a, b) =>
          compareText(a.file, b.file) ||
          a.line - b.line ||
          a.column - b.column ||
          compareText(canonicalJson(a), canonicalJson(b)),
      ),
  });
}
export * from './evolution.js';
export { components } from './components.js';
