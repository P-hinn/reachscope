import ts from 'typescript';

function identifier(text: string): boolean {
  return (
    /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u.test(text) &&
    ![
      'this',
      'default',
      'new',
      'class',
      'function',
      'return',
      'import',
      'export',
      'var',
      'let',
      'const',
      'for',
      'if',
      'else',
      'switch',
      'catch',
      'null',
      'false',
      'true',
      'delete',
      'typeof',
      'void',
      'in',
      'instanceof',
      'await',
      'yield',
    ].includes(text)
  );
}

function key(node: ts.NamedDeclaration) {
  if (!node.name || !(ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) return;
  if (identifier(node.name.text)) return node.name.text;
}

// A local name always shadows its outer binding, including defaults and rest
// bindings whose value cannot be projected as a single module-level expression.
function collectNames(
  name: ts.BindingName,
  visit: (name: string, value?: string) => void,
  value?: string,
) {
  if (ts.isIdentifier(name)) {
    visit(name.text, value);
    return;
  }
  for (const entry of name.elements) {
    if (!ts.isBindingElement(entry)) continue;
    const source = entry.propertyName ?? entry.name;
    const path =
      value &&
      ts.isObjectBindingPattern(name) &&
      !entry.initializer &&
      !entry.dotDotDotToken &&
      ts.isIdentifier(source)
        ? value + '.' + source.text
        : undefined;
    collectNames(entry.name, visit, path);
  }
}

function imports(file: ts.SourceFile) {
  const result = new Set<string>();
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      if (clause?.name) result.add(clause.name.text);
      const names = clause?.namedBindings;
      if (names && ts.isNamespaceImport(names)) result.add(names.name.text);
      if (names && ts.isNamedImports(names))
        for (const element of names.elements) result.add(element.name.text);
    }
    if (ts.isVariableStatement(statement))
      for (const decl of statement.declarationList.declarations)
        collectNames(decl.name, (local) => result.add(local));
    if (ts.isFunctionDeclaration(statement) && statement.name) result.add(statement.name.text);
  }
  return result;
}

function transparentValue(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text;
  if (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    ts.isIdentifier(expr.name)
  )
    return expr.expression.text + '.' + expr.name.text;
}
function resolveAlias(path: string | undefined, aliases: Map<string, string | undefined>) {
  if (!path) return;
  const root = path.split('.')[0];
  if (!root || !aliases.has(root)) return path;
  const target = aliases.get(root);
  return target && target + path.slice(root.length);
}

function returned(method: ts.ObjectLiteralElementLike, extended: boolean) {
  const fn = ts.isMethodDeclaration(method)
    ? method
    : ts.isPropertyAssignment(method) &&
        (ts.isFunctionExpression(method.initializer) || ts.isArrowFunction(method.initializer))
      ? method.initializer
      : undefined;
  const body = fn?.body;
  if (!fn || !body) return;
  let value = ts.isBlock(body) ? body.statements.find(ts.isReturnStatement)?.expression : body;
  while (value && ts.isParenthesizedExpression(value)) value = value.expression;
  if (!value || !ts.isObjectLiteralExpression(value)) return;
  const aliases = new Map<string, string | undefined>();
  const bind = (name: string, origin?: string) => aliases.set(name, origin);
  for (const parameter of fn.parameters) collectNames(parameter.name, bind);
  if (ts.isFunctionExpression(fn) && fn.name) bind(fn.name.text);
  if (ts.isBlock(body)) {
    let returns = 0;
    function inspect(node: ts.Node) {
      if (ts.isFunctionLike(node)) return;
      if (ts.isReturnStatement(node)) returns++;
      ts.forEachChild(node, inspect);
    }
    inspect(body);
    if (returns !== 1) return;
    // Register the entire scope before following const chains. This also
    // prevents a forward reference from accidentally using a module import.
    for (const statement of body.statements) {
      if (ts.isVariableStatement(statement))
        for (const decl of statement.declarationList.declarations) collectNames(decl.name, bind);
      else if (
        (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
        statement.name
      )
        bind(statement.name.text);
    }
    for (const statement of body.statements) {
      if (ts.isReturnStatement(statement)) break;
      if (
        !ts.isVariableStatement(statement) ||
        !(statement.declarationList.flags & ts.NodeFlags.Const)
      )
        continue;
      for (const decl of statement.declarationList.declarations) {
        if (!decl.initializer || (!extended && !ts.isIdentifier(decl.name))) continue;
        const origin = resolveAlias(transparentValue(decl.initializer), aliases);
        collectNames(decl.name, bind, origin);
      }
    }
  }
  return { value, aliases };
}

export function componentScope(script: string, setup: string, jsx: boolean, extended: boolean) {
  const parse = (code: string) =>
    ts.createSourceFile(
      'component.ts',
      code,
      ts.ScriptTarget.Latest,
      true,
      jsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  const module = parse(script);
  const setupModule = parse(setup);
  const visible = imports(setupModule);
  const hidden = imports(module);
  const bindings = new Map<string, string | undefined>();
  const unsupported: string[] = [];
  function expose(
    object: ts.ObjectLiteralExpression,
    mode: 'members' | 'values' | 'locals',
    aliases = new Map<string, string | undefined>(),
  ) {
    const previous = new Set<string>();
    for (const entry of object.properties) {
      const name = key(entry);
      if (!name) {
        if (ts.isSpreadAssignment(entry) || (entry.name && ts.isComputedPropertyName(entry.name))) {
          unsupported.push('Spread or computed option keys');
          for (const prior of previous) bindings.set(prior, undefined);
          previous.clear();
        }
        continue;
      }
      const expr = ts.isShorthandPropertyAssignment(entry)
        ? name
        : ts.isPropertyAssignment(entry)
          ? transparentValue(entry.initializer)
          : undefined;
      const source = resolveAlias(expr, aliases);
      previous.add(name);
      bindings.set(name, mode === 'locals' ? undefined : source);
    }
  }
  for (const statement of module.statements) {
    if (!ts.isExportAssignment(statement)) continue;
    const expr = statement.expression;
    const object = ts.isCallExpression(expr) ? expr.arguments[0] : expr;
    if (!object || !ts.isObjectLiteralExpression(object)) {
      unsupported.push('Non-literal component options');
      continue;
    }
    for (const option of object.properties) {
      const name = key(option);
      if (!name) {
        unsupported.push('Spread or computed component options');
        for (const prior of bindings.keys()) bindings.set(prior, undefined);
        continue;
      }
      if (name === 'setup' || name === 'data') {
        const result = returned(option, extended);
        if (result) expose(result.value, name === 'setup' ? 'values' : 'locals', result.aliases);
        else unsupported.push('No statically returned object for ' + name);
      }
      if (!ts.isPropertyAssignment(option)) continue;
      const value = option.initializer;
      if (['components', 'methods', 'computed', 'props', 'inject'].includes(name)) {
        if (ts.isObjectLiteralExpression(value))
          expose(value, name === 'methods' || name === 'components' ? 'members' : 'locals');
        else if (ts.isArrayLiteralExpression(value)) {
          for (const entry of value.elements)
            if (ts.isStringLiteral(entry) && identifier(entry.text))
              bindings.set(entry.text, undefined);
        } else unsupported.push('Non-literal ' + name);
      }
      if (['mixins', 'extends'].includes(name)) unsupported.push('Inherited component options');
    }
  }
  function props(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'defineProps'
    ) {
      const type = node.typeArguments?.[0],
        value = node.arguments[0];
      if (type && ts.isTypeLiteralNode(type))
        for (const item of type.members) {
          const name = key(item);
          if (name) bindings.set(name, undefined);
        }
      if (value && ts.isObjectLiteralExpression(value)) expose(value, 'locals');
      if (value && ts.isArrayLiteralExpression(value))
        for (const entry of value.elements)
          if (ts.isStringLiteral(entry) && identifier(entry.text))
            bindings.set(entry.text, undefined);
    }
    ts.forEachChild(node, props);
  }
  props(setupModule);
  // Capture Options API aliases before declaring their template names. This avoids
  // self-referential const initializers and never reevaluates an expression.
  let prelude = '',
    block = '{\n';
  let serial = 0;
  for (const [name, value] of bindings) {
    if (visible.has(name)) continue;
    visible.add(name);
    if (value) {
      let alias: string;
      do {
        alias = '__reachscopeBinding' + serial++;
      } while (script.includes(alias) || setup.includes(alias));
      prelude += 'const ' + alias + ' = ' + value + ';\n';
      block += 'const ' + name + ' = ' + alias + ';\n';
    } else block += 'let ' + name + ';\n';
  }
  for (const name of visible) hidden.delete(name);
  return { visible, hidden: [...hidden], prelude: prelude + block, unsupported };
}
