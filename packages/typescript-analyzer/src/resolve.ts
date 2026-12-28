import ts from 'typescript';
import { UNKNOWN } from '@reachscope/shared';
import type { Project } from './project.js';
import { valueUse } from './uses.js';

export interface Binding {
  factoryResult?: boolean;
  pendingImport?: boolean;
  packageName: string;
  symbol: string;
  specifier: string;
  namespace?: ts.SourceFile;
  typeOnly?: boolean;
  uncertain?: string;
}

function uncertain(binding: Binding, reason: string): Binding {
  return { ...binding, symbol: UNKNOWN, uncertain: reason };
}

export function unwrap(expr: ts.Expression, throughAwait = true): ts.Expression {
  while (
    ts.isAsExpression(expr) ||
    ts.isTypeAssertionExpression(expr) ||
    ts.isParenthesizedExpression(expr) ||
    ts.isNonNullExpression(expr) ||
    ts.isSatisfiesExpression(expr) ||
    (throughAwait && ts.isAwaitExpression(expr))
  )
    expr = expr.expression;
  return expr;
}
function nameOf(name: ts.PropertyName): string | undefined {
  if (ts.isComputedPropertyName(name))
    return ts.isStringLiteralLike(name.expression) ? name.expression.text : undefined;
  return name.text;
}

export function createResolver(project: Project) {
  const { checker, lookup } = project;
  const active = new Set<ts.Node>();
  const exportsInProgress = new Set<string>();
  const resolvedSymbols = new Map<ts.Symbol, Binding | undefined>();
  const resolvedExports = new Map<string, Binding | undefined>();
  const escapedByFile = new Map<ts.SourceFile, Set<ts.Symbol>>();
  const activeValues = new Set<ts.Node>();

  // Only infer fixed members of local literal containers. Passing the container
  // elsewhere or writing through it invalidates every member, even before the write.
  function escapes(declaration: ts.VariableDeclaration, symbol: ts.Symbol) {
    if (!(declaration.parent.flags & ts.NodeFlags.Const)) return true;
    const statement = declaration.parent.parent;
    if (
      ts.isVariableStatement(statement) &&
      statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
      return true;
    const file = declaration.getSourceFile();
    const cached = escapedByFile.get(file);
    if (cached) return cached.has(symbol);
    const escaped = new Set<ts.Symbol>();
    function scan(node: ts.Node) {
      if (ts.isIdentifier(node)) {
        const owner = node.parent;
        const target = ts.isShorthandPropertyAssignment(owner)
          ? checker.getShorthandAssignmentValueSymbol(owner)
          : checker.getSymbolAtLocation(node);
        if (target && !(ts.isVariableDeclaration(owner) && owner.name === node)) {
          const { depth, write, escape } = valueUse(node, checker);
          if (
            write ||
            (!depth &&
              (escape ||
                !project.extended ||
                !ts.isVariableDeclaration(owner) ||
                ts.isIdentifier(owner.name)))
          )
            escaped.add(target);
        }
      }
      ts.forEachChild(node, scan);
    }
    scan(file);
    escapedByFile.set(file, escaped);
    return escaped.has(symbol);
  }

  function selectedValue(
    target: ts.Expression,
    key: string | undefined,
    tail: string[] = [],
  ): Binding | undefined {
    if (
      project.extended &&
      key !== undefined &&
      tail.length < 16 &&
      (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target))
    ) {
      const step = ts.isPropertyAccessExpression(target)
        ? target.name.text
        : literal(target.argumentExpression);
      if (step !== undefined) return selectedValue(unwrap(target.expression), step, [key, ...tail]);
    }
    const ref = ts.isIdentifier(target) ? checker.getSymbolAtLocation(target) : undefined;
    const decl = ref?.valueDeclaration;
    const variable = decl && ts.isVariableDeclaration(decl) ? decl : undefined;
    let value = variable?.initializer ? unwrap(variable.initializer) : target;
    if (
      project.extended &&
      ts.isCallExpression(value) &&
      ts.isPropertyAccessExpression(value.expression) &&
      ts.isIdentifier(value.expression.expression) &&
      value.expression.expression.text === 'Object' &&
      value.expression.name.text === 'freeze' &&
      !checker.getSymbolAtLocation(value.expression.expression) &&
      value.arguments[0]
    )
      value = unwrap(value.arguments[0]);
    if (!ts.isObjectLiteralExpression(value) && !ts.isArrayLiteralExpression(value)) return;
    if (activeValues.has(value) || activeValues.size > 40) return;
    activeValues.add(value);
    try {
      const candidates = new Map<string, ts.Expression>();
      let unstable = false;
      if (ts.isObjectLiteralExpression(value)) {
        for (const entry of value.properties) {
          const name = entry.name && nameOf(entry.name);
          if (
            !name ||
            (!ts.isPropertyAssignment(entry) && !ts.isShorthandPropertyAssignment(entry))
          ) {
            unstable = true;
            continue;
          }
          candidates.set(name, ts.isPropertyAssignment(entry) ? entry.initializer : entry.name);
        }
      } else {
        value.elements.forEach((element, i) => {
          if (ts.isSpreadElement(element)) unstable = true;
          else candidates.set(String(i), element);
        });
      }
      if (key === undefined) {
        const bindings = [...candidates.values()]
          .map(resolve)
          .filter((b): b is Binding => b !== undefined);
        const first = bindings[0];
        if (first)
          return uncertain(
            {
              ...first,
              packageName: bindings.every((b) => b.packageName === first.packageName)
                ? first.packageName
                : UNKNOWN,
            },
            'A runtime index selects from a local collection.',
          );
        return;
      }
      const selected = candidates.get(key);
      const [next, ...rest] = tail;
      const origin =
        selected &&
        (next === undefined ? resolve(selected) : selectedValue(unwrap(selected), next, rest));
      if (origin && (unstable || (ref && variable && escapes(variable, ref))))
        return uncertain(origin, 'A collection may have been modified or passed to another scope.');
      return origin;
    } finally {
      activeValues.delete(value);
    }
  }

  function imported(
    specifier: string,
    source: ts.SourceFile,
    symbol: string,
    typeOnly = false,
  ): Binding | undefined {
    const { local, external, conflict } = lookup(specifier, source);
    if (conflict) return { packageName: UNKNOWN, symbol, specifier, typeOnly, uncertain: conflict };
    if (external) return { packageName: external, symbol, specifier, typeOnly };
    if (!local && project.virtualModules?.includes(specifier))
      return {
        packageName: UNKNOWN,
        symbol,
        specifier,
        typeOnly,
        uncertain: 'Virtual module requires a generated local mapping.',
      };
    if (!local) return;
    if (symbol === '*')
      return { namespace: local, packageName: UNKNOWN, symbol, specifier, typeOnly };
    const result = exported(local, symbol);
    if (result) return typeOnly ? { ...result, typeOnly } : result;
  }

  function exported(source: ts.SourceFile, name: string): Binding | undefined {
    const key = source.fileName + '\0' + name;
    if (exportsInProgress.has(key)) return;
    if (resolvedExports.has(key)) return resolvedExports.get(key);
    exportsInProgress.add(key);
    let result: Binding | undefined;
    try {
      const module = checker.getSymbolAtLocation(source);
      const symbol = module && checker.getExportsOfModule(module).find((s) => s.name === name);
      // The checker can flatten local stars, losing the type-only flag on an
      // intermediate edge, and cannot enumerate an absent external package.
      // Only a direct declaration here takes precedence over all star edges.
      if (symbol?.declarations?.some((d) => d.getSourceFile() === source)) {
        result = resolveSymbol(symbol);
      } else {
        const stars: Binding[] = [];
        for (const stmt of source.statements) {
          if (
            !ts.isExportDeclaration(stmt) ||
            !stmt.moduleSpecifier ||
            !ts.isStringLiteralLike(stmt.moduleSpecifier)
          )
            continue;
          if (!stmt.exportClause && name !== 'default') {
            const target = imported(stmt.moduleSpecifier.text, source, name, stmt.isTypeOnly);
            if (target) stars.push(target);
          }
        }
        const first = stars.find((candidate) => !candidate.typeOnly) ?? stars[0];
        if (first)
          result = stars.some(
            (b) =>
              b.packageName !== first.packageName ||
              b.symbol !== first.symbol ||
              b.specifier !== first.specifier,
          )
            ? uncertain(
                { ...first, packageName: UNKNOWN },
                'Multiple star exports could supply this name.',
              )
            : first;
      }
      resolvedExports.set(key, result);
      return result;
    } finally {
      exportsInProgress.delete(key);
    }
  }
  function member(base: Binding | undefined, name: string | undefined): Binding | undefined {
    if (!base) return;
    if (base.uncertain) return base;
    if (base.pendingImport)
      return uncertain(
        base,
        'Dynamic import returns a Promise. The namespace has not been awaited.',
      );
    if (!name) return uncertain(base, 'Computed property cannot be resolved to a single export.');
    if (base.namespace) {
      const target = exported(base.namespace, name);
      return target && base.typeOnly ? { ...target, typeOnly: true } : target;
    }
    return { ...base, symbol: base.symbol === '*' ? name : base.symbol + '.' + name };
  }
  // Bound both the traversal and constructed text. No identifier, getter,
  // function or tagged template from the inspected project is evaluated.
  function literal(expr: ts.Expression): string | undefined {
    let remaining = 64;
    function constant(input: ts.Expression, depth: number): string | number | undefined {
      if (--remaining < 0 || depth > 12) return;
      const x = unwrap(input);
      if (ts.isStringLiteralLike(x)) return x.text;
      if (ts.isNumericLiteral(x)) return Number(x.text);
      const next = (n: ts.Expression) => constant(n, depth + 1);
      if (ts.isIdentifier(x)) {
        const d = checker.getSymbolAtLocation(x)?.valueDeclaration;
        if (
          !d ||
          !ts.isVariableDeclaration(d) ||
          !d.initializer ||
          !(d.parent.flags & ts.NodeFlags.Const)
        )
          return;
        if (project.extended || ts.isStringLiteralLike(d.initializer)) return next(d.initializer);
      }
      if (!project.extended) return;
      if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const a = next(x.left),
          b = next(x.right);
        if (a === undefined || b === undefined) return;
        if (typeof a === 'number' && typeof b === 'number')
          return Number.isFinite(a + b) ? a + b : undefined;
        const text = String(a) + String(b);
        return text.length <= 4096 ? text : undefined;
      }
      if (ts.isTemplateExpression(x)) {
        let text = x.head.text;
        for (const span of x.templateSpans) {
          const value = next(span.expression);
          if (value === undefined) return;
          text += String(value) + span.literal.text;
          if (text.length > 4096) return;
        }
        return text;
      }
    }
    const result = constant(expr, 0);
    return result === undefined ? undefined : String(result);
  }
  function load(node: ts.CallExpression): 'require' | 'import' | undefined {
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) return 'import';
    if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
      const symbol = checker.getSymbolAtLocation(node.expression);
      if (!symbol?.declarations?.some((decl) => !decl.getSourceFile().isDeclarationFile))
        return 'require';
    }
  }
  function bindingElement(element: ts.BindingElement): Binding | undefined {
    const parent = element.parent.parent;
    if (!ts.isVariableDeclaration(parent) && !ts.isBindingElement(parent)) return;
    if (
      project.extended &&
      ts.isVariableDeclaration(parent) &&
      parent.initializer &&
      parent.parent.flags & ts.NodeFlags.Const &&
      !element.initializer &&
      !element.dotDotDotToken
    ) {
      const key = ts.isArrayBindingPattern(element.parent)
        ? String(element.parent.elements.indexOf(element))
        : element.propertyName
          ? nameOf(element.propertyName)
          : ts.isIdentifier(element.name)
            ? element.name.text
            : undefined;
      const origin = selectedValue(unwrap(parent.initializer), key);
      if (origin) return origin;
    }
    const source = ts.isBindingElement(parent)
      ? bindingElement(parent)
      : parent.initializer && resolve(parent.initializer);
    if (!source) return;
    if (element.dotDotDotToken || !ts.isObjectBindingPattern(element.parent) || element.initializer)
      return uncertain(
        source,
        'Rest, default or indexed destructuring may change the selected value.',
      );
    const name = element.propertyName
      ? nameOf(element.propertyName)
      : ts.isIdentifier(element.name)
        ? element.name.text
        : undefined;
    const result = member(source, name);
    if (result && ts.isVariableDeclaration(parent) && !(parent.parent.flags & ts.NodeFlags.Const))
      return uncertain(result, 'Mutable destructuring may be reassigned.');
    return result;
  }

  function fromDeclaration(decl: ts.Declaration): Binding | undefined {
    const source = decl.getSourceFile();
    if (ts.isImportClause(decl) || ts.isImportSpecifier(decl) || ts.isNamespaceImport(decl)) {
      const clause = ts.isImportClause(decl)
        ? decl
        : ts.isImportSpecifier(decl)
          ? decl.parent.parent
          : decl.parent;
      const module = clause.parent.moduleSpecifier;
      if (!ts.isStringLiteralLike(module)) return;
      const name = ts.isImportClause(decl)
        ? 'default'
        : ts.isNamespaceImport(decl)
          ? '*'
          : (decl.propertyName ?? decl.name).text;
      return imported(
        module.text,
        source,
        name,
        clause.isTypeOnly || (ts.isImportSpecifier(decl) && decl.isTypeOnly),
      );
    }
    if (ts.isImportEqualsDeclaration(decl) && ts.isExternalModuleReference(decl.moduleReference)) {
      const module = decl.moduleReference.expression;
      if (ts.isStringLiteralLike(module))
        return imported(module.text, source, '*', decl.isTypeOnly);
    }
    if (ts.isExportSpecifier(decl)) {
      const statement = decl.parent.parent;
      const specifier = statement.moduleSpecifier;
      if (specifier && ts.isStringLiteralLike(specifier))
        return imported(
          specifier.text,
          source,
          (decl.propertyName ?? decl.name).text,
          statement.isTypeOnly || decl.isTypeOnly,
        );
      const local = checker.getExportSpecifierLocalTargetSymbol(decl);
      const target = local && resolveSymbol(local);
      return target && (statement.isTypeOnly || decl.isTypeOnly)
        ? { ...target, typeOnly: true }
        : target;
    }
    if (ts.isNamespaceExport(decl)) {
      const specifier = decl.parent.moduleSpecifier;
      if (specifier && ts.isStringLiteralLike(specifier))
        return imported(specifier.text, source, '*', decl.parent.isTypeOnly);
    }
    if (ts.isExportAssignment(decl)) return resolve(decl.expression);
    if (ts.isBindingElement(decl)) return bindingElement(decl);
    if (ts.isVariableDeclaration(decl) && decl.initializer) {
      const init = unwrap(decl.initializer);
      if (ts.isCallExpression(init) && !load(init)) {
        const factory = resolve(init.expression);
        if (factory)
          return uncertain(
            { ...factory, factoryResult: true },
            'A factory result may expose different methods from the imported API.',
          );
      }
      const value = resolve(decl.initializer);
      if (value && !(decl.parent.flags & ts.NodeFlags.Const))
        return uncertain(value, 'A mutable binding may be reassigned.');
      return value;
    }
  }
  function resolveSymbol(symbol: ts.Symbol): Binding | undefined {
    if (resolvedSymbols.has(symbol)) return resolvedSymbols.get(symbol);
    const decl = symbol.declarations?.[0];
    if (!decl || active.has(decl) || active.size > 80) return;
    active.add(decl);
    try {
      const result = fromDeclaration(decl);
      resolvedSymbols.set(symbol, result);
      return result;
    } finally {
      active.delete(decl);
    }
  }

  function resolve(expr: ts.Expression): Binding | undefined {
    const node = unwrap(expr, false);
    if (ts.isAwaitExpression(node)) {
      const value = resolve(node.expression);
      return value?.pendingImport ? { ...value, pendingImport: false } : value;
    }
    if (
      project.extended &&
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.CommaToken
    )
      return resolve(node.right);
    if (ts.isIdentifier(node)) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      return symbol && resolveSymbol(symbol);
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const name = ts.isPropertyAccessExpression(node)
        ? node.name.text
        : literal(node.argumentExpression);
      const target = unwrap(node.expression);
      if (project.traceLocalValues) {
        const selected = selectedValue(target, name);
        if (selected) return selected;
      }
      if (ts.isCallExpression(target) && !load(target)) {
        const factory = resolve(target.expression);
        return (
          factory && uncertain(factory, 'The return value of a call has no verified API identity.')
        );
      }
      return member(resolve(node.expression), name);
    }
    if (ts.isCallExpression(node) && load(node)) {
      const arg = node.arguments[0];
      const specifier = arg && literal(arg);
      if (specifier) {
        const binding = imported(specifier, node.getSourceFile(), '*');
        return binding && load(node) === 'import' ? { ...binding, pendingImport: true } : binding;
      }
      return {
        packageName: UNKNOWN,
        specifier: UNKNOWN,
        symbol: UNKNOWN,
        uncertain: 'Non-literal module specifier.',
      };
    }
    if (project.traceLocalValues && (ts.isNewExpression(node) || ts.isCallExpression(node))) {
      for (const argument of node.arguments ?? []) {
        const origin = resolve(argument);
        if (origin)
          return uncertain(
            { ...origin, factoryResult: true },
            'A returned value may wrap or replace an imported argument.',
          );
      }
    }
    if (ts.isConditionalExpression(node)) {
      const yes = resolve(node.whenTrue),
        no = resolve(node.whenFalse);
      if (
        yes &&
        no &&
        !yes.uncertain &&
        !no.uncertain &&
        yes.packageName === no.packageName &&
        yes.symbol === no.symbol &&
        yes.specifier === no.specifier &&
        !!yes.typeOnly === !!no.typeOnly &&
        !!yes.pendingImport === !!no.pendingImport
      )
        return yes;
      const candidate = yes ?? no;
      if (candidate)
        return uncertain(
          {
            ...candidate,
            specifier: yes && no && yes.specifier !== no.specifier ? UNKNOWN : candidate.specifier,
            packageName:
              yes && no && yes.packageName !== no.packageName ? UNKNOWN : candidate.packageName,
          },
          'A conditional expression chooses between different values.',
        );
    }
  }
  function resolveType(name: ts.EntityName): Binding | undefined {
    return ts.isQualifiedName(name)
      ? member(resolveType(name.left), name.right.text)
      : resolve(name);
  }
  return { resolve, imported, load, literal, resolveType, member };
}
