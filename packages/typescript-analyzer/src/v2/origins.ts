import ts from 'typescript';
import type { Site } from '@reachscope/shared/semantic';
import type { Project } from '../project.js';
import { unwrap, type Binding, type createResolver } from '../resolve.js';
import { valueAliases } from './value-alias.js';
import { mutationIndex } from './aliases.js';

export const access = (n: ts.Node): n is ts.PropertyAccessExpression | ts.ElementAccessExpression =>
  ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
type Trace = { binding: Binding; code: string; quality: Site['quality']; alternatives?: Binding[] };

/** Index local data flow once per program. Each query gets a fresh traversal budget. */
export function createTracer(project: Project, resolver: ReturnType<typeof createResolver>) {
  const { checker, sources } = project;
  const valueAlias = valueAliases(project);
  const mutations = mutationIndex(checker, valueAlias);
  const { assigned, unsafe } = mutations;
  const argumentsByParameter = new Map<ts.ParameterDeclaration, (ts.Expression | undefined)[]>();
  const imports = new Map<ts.ParameterDeclaration, Binding>();
  const continuations = new Set<ts.CallExpression>();
  const thenCalls: ts.CallExpression[] = [];
  const commonJs = new Set<ts.VariableDeclaration>();
  const sym = (id: ts.Identifier) =>
    ts.isShorthandPropertyAssignment(id.parent)
      ? checker.getShorthandAssignmentValueSymbol(id.parent)
      : checker.getSymbolAtLocation(id);
  function continuation(call: ts.CallExpression) {
    const member = unwrap(call.expression, false);
    if (!access(member)) return;
    let loader = unwrap(member.expression, false);
    const visited = new Set<ts.Symbol>();
    while (ts.isIdentifier(loader)) {
      const s = sym(loader);
      if (!s || visited.has(s) || visited.size >= 24 || assigned.has(s) || unsafe.get(s) === 0)
        return;
      visited.add(s);
      const d = s.valueDeclaration;
      if (
        !d ||
        !ts.isVariableDeclaration(d) ||
        !d.initializer ||
        !(d.parent.flags & ts.NodeFlags.Const)
      )
        return;
      loader = unwrap(d.initializer, false);
    }
    if (!ts.isCallExpression(loader) || resolver.load(loader) !== 'import') return;
    const callback = call.arguments[0];
    if (
      !callback ||
      (!ts.isArrowFunction(callback) && !(ts.isFunctionExpression(callback) && !callback.name))
    )
      return;
    const p = callback.parameters[0];
    const binding = resolver.resolve(loader);
    if (!p || p.initializer || p.dotDotDotToken || !binding?.pendingImport || binding.uncertain)
      return;
    imports.set(p, { ...binding, pendingImport: false });
    continuations.add(call);
  }
  function collect(n: ts.Node) {
    if (ts.isIdentifier(n)) {
      const s = sym(n);
      if (s) mutations.add(n, s);
    }
    if (ts.isVariableDeclaration(n) && !(n.parent.flags & ts.NodeFlags.Const) && n.initializer) {
      const init = unwrap(n.initializer, false);
      if (ts.isCallExpression(init) && resolver.load(init) === 'require') commonJs.add(n);
    }
    if (ts.isCallExpression(n)) {
      const callee = unwrap(n.expression, false);
      if (
        ts.isPropertyAccessExpression(callee)
          ? callee.name.text === 'then'
          : ts.isElementAccessExpression(callee) &&
            resolver.literal(callee.argumentExpression) === 'then'
      )
        thenCalls.push(n);
      let signature = checker.getResolvedSignature(n)?.declaration;
      if (signature && ts.isFunctionDeclaration(signature) && !signature.body && signature.name)
        signature = sym(signature.name)?.declarations?.find(
          (d): d is ts.FunctionDeclaration => ts.isFunctionDeclaration(d) && !!d.body,
        );
      if (signature) {
        let target = unwrap(n.expression);
        while (access(target)) target = unwrap(target.expression);
        const symbol = ts.isIdentifier(target) && sym(target);
        if (symbol && !valueAlias(symbol)) signature = undefined;
      }
      if (
        signature &&
        (ts.isFunctionDeclaration(signature) ||
          ts.isArrowFunction(signature) ||
          ts.isFunctionExpression(signature))
      ) {
        let i = 0;
        let spread = false;
        for (const parameter of signature.parameters) {
          if (ts.isIdentifier(parameter.name) && parameter.name.text === 'this') continue;
          if (parameter.dotDotDotToken) break;
          const argument = n.arguments[i++];
          if (argument && ts.isSpreadElement(argument)) spread = true;
          const list = argumentsByParameter.get(parameter) ?? [];
          list.push(spread ? undefined : argument);
          argumentsByParameter.set(parameter, list);
        }
      }
    }
    ts.forEachChild(n, collect);
  }
  sources.forEach(collect);
  mutations.propagate();
  thenCalls.forEach(continuation);
  const key = resolver.literal;
  function fromImport(parameter: ts.ParameterDeclaration, parts: string[]): Trace | undefined {
    let binding = imports.get(parameter);
    if (!binding || !parts.length) return;
    for (const key of parts) binding = resolver.member(binding, key);
    if (!binding || binding.namespace || binding.uncertain || binding.typeOnly) return;
    return { binding, quality: 'CONFIRMED_STATIC', code: 'IMPORT_CONTINUATION' };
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
      // JS require variables also have Alias flags. Following them blindly
      // loses the declaration, including evidence about reassignment.
      const alias =
        local && local.flags & ts.SymbolFlags.Alias && path.length && !resolver.resolve(x)?.typeOnly
          ? valueAlias(local)
          : undefined;
      const s =
        alias?.valueDeclaration &&
        !local?.declarations?.some((d) => ts.isBindingElement(d) || ts.isVariableDeclaration(d))
          ? alias
          : local;
      const d = s?.valueDeclaration ?? s?.declarations?.[0];

      function guarded(
        value: Trace | undefined,
        origin?: ts.VariableDeclaration,
      ): Trace | undefined {
        if (!value) return;
        if (s && assigned.has(s)) {
          if (value.quality !== 'CONFIRMED_STATIC') return;
          return { ...value, quality: 'UNKNOWN', code: 'WRITE_OR_ESCAPE' };
        }
        if (s && path.length > (unsafe.get(s) ?? Infinity)) {
          const projection =
            origin && project.docs.get(origin.getSourceFile().fileName)?.projection;
          if (!origin || !projection || projection.map(origin.getStart()))
            return { ...value, quality: 'UNKNOWN', code: 'WRITE_OR_ESCAPE' };
        }
        if (origin && commonJs.has(origin) && value.quality === 'CONFIRMED_STATIC')
          return { ...value, code: 'STABLE_REQUIRE' };
        return value;
      }
      const stable = (decl: ts.VariableDeclaration) =>
        !!(decl.parent.flags & ts.NodeFlags.Const) ||
        (commonJs.has(decl) && s?.declarations?.length === 1);
      if (d && ts.isBindingElement(d)) {
        const parts = [...path];
        let cursor: ts.Node = d;
        while (ts.isBindingElement(cursor)) {
          if (cursor.initializer || cursor.dotDotDotToken) return;
          const name = cursor.propertyName ?? cursor.name;
          const part = ts.isArrayBindingPattern(cursor.parent)
            ? String(cursor.parent.elements.indexOf(cursor))
            : ts.isComputedPropertyName(name)
              ? key(name.expression)
              : ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)
                ? name.text
                : undefined;
          if (part === undefined) return;
          parts.unshift(part);
          cursor = cursor.parent.parent;
        }
        if (ts.isParameter(cursor)) return guarded(parameterTrace(cursor, parts));
        if (ts.isVariableDeclaration(cursor) && cursor.initializer && stable(cursor))
          return guarded(next(cursor.initializer, parts), cursor);
      }
      if (d && ts.isVariableDeclaration(d) && d.initializer && stable(d))
        return guarded(next(d.initializer), d);
      if (d && ts.isParameter(d)) return guarded(parameterTrace(d, path));
      return guarded(direct(x, path));
    }
    function parameterTrace(d: ts.ParameterDeclaration, parts: string[]): Trace | undefined {
      if (imports.has(d)) return fromImport(d, parts);
      const args = argumentsByParameter.get(d) ?? [];
      if (!args.length || args.length > 24) return;
      const values = args.map((a) => a && next(a, parts));
      const origins = new Map<string, Binding>();
      for (const value of values) {
        if (!value) continue;
        for (const b of [value.binding, ...(value.alternatives ?? [])])
          origins.set(JSON.stringify([b.packageName, b.specifier, b.symbol]), b);
      }
      const [binding, ...alternatives] = origins.values();
      if (!binding) return;
      const same = !alternatives.length && values.every((v) => v?.quality === 'CONFIRMED_STATIC');
      return {
        binding,
        alternatives,
        quality: same ? 'PROBABLE' : 'POSSIBLE',
        code: same ? 'OBSERVED_ARGUMENT' : 'MULTIPLE_ARGUMENTS',
      };
    }
    if (ts.isObjectLiteralExpression(x) && path.length) {
      const [head, ...tail] = path;
      let opaque = false;
      const chosen = (value: Trace | undefined): Trace | undefined =>
        value && opaque ? { ...value, code: 'OPAQUE_OVERRIDE', quality: 'UNKNOWN' } : value;
      for (let i = x.properties.length - 1; i >= 0; i--) {
        const p = x.properties[i];
        if (!p) continue;
        if (ts.isSpreadAssignment(p)) {
          const value = next(p.expression);
          if (value) return chosen(value);
          // A known overwrite with a non-library value blocks earlier origins.
          // An opaque spread could overwrite them, so retain only uncertainty.
          const spread = unwrap(p.expression);
          if (!ts.isObjectLiteralExpression(spread)) opaque = true;
          else
            for (const prop of spread.properties) {
              if (!prop.name || ts.isComputedPropertyName(prop.name)) opaque = true;
              else if (prop.name.text === head) return;
            }
          continue;
        }
        const name = ts.isComputedPropertyName(p.name) ? key(p.name.expression) : p.name.text;
        if (name === undefined) {
          opaque = true;
          continue;
        }
        if (name === head)
          return chosen(
            ts.isPropertyAssignment(p)
              ? next(p.initializer, tail)
              : ts.isShorthandPropertyAssignment(p)
                ? next(p.name, tail)
                : undefined,
          );
      }
      return;
    }
    if (ts.isArrayLiteralExpression(x) && path.length) {
      const index = path[0];
      if (!index || !/^(?:0|[1-9]\d*)$/.test(index)) return;
      const value = x.elements[Number(index)];
      return value && !x.elements.some(ts.isSpreadElement) ? next(value, path.slice(1)) : undefined;
    }
    return direct(x, path);
  }
  function direct(x: ts.Expression, path: string[]): Trace | undefined {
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
  return {
    key,
    sym,
    continuations,
    assigned,
    unsafe,
    inspectReferences: imports.size > 0 || commonJs.size > 0,
    trace(expr: ts.Expression) {
      fuel = 256;
      return trace(expr);
    },
  };
}
