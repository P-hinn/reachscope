import ts from 'typescript';
import { parse } from '@vue/compiler-sfc';
import { analyzeFiles } from '@reachscope/core';
import { projectVue } from '@reachscope/vue-analyzer';
import type { Procedure, Query, Prediction, Method } from './contracts.js';

const yes = (reason: string): Prediction => ({ actual: 'CALL', reason });
const no = (reason: string): Prediction => ({ actual: 'NO_CALL', reason });
const unknown = (reason: string): Prediction => ({ actual: 'UNKNOWN', reason });

export const text: Procedure = ({ files, target }) => {
  const symbol = target.symbol.split('.').at(-1) ?? target.symbol;
  const pattern = new RegExp(
    String.raw`\b${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\s*(?:\?\.)?\s*\(`,
  );
  for (const [path, source] of Object.entries(files)) {
    if (!path.endsWith('.json') && pattern.test(source))
      return yes('Text resembles a call to ' + symbol + ' in ' + path);
  }
  return no('No matching callee spelling.');
};

function packageName(specifier: string) {
  return specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');
}

/** Per-file import table, no checker, scope chain, assignment propagation or module graph. */
export const ast: Procedure = ({ files, target }) => {
  let ambiguous = false;
  for (const [path, content] of Object.entries(files)) {
    if (path.endsWith('.json')) continue;
    const vue = path.endsWith('.vue');
    const code = vue ? projectVue(path, content).text : content;
    const file = ts.createSourceFile(vue ? path + '.ts' : path, code, ts.ScriptTarget.Latest, true);
    const local = new Map<string, string>();
    for (const statement of file.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteralLike(statement.moduleSpecifier) ||
        packageName(statement.moduleSpecifier.text) !== target.packageName
      )
        continue;
      const clause = statement.importClause;
      if (!clause || clause.isTypeOnly) continue;
      if (clause.name) local.set(clause.name.text, 'default');
      const binding = clause.namedBindings;
      if (binding && ts.isNamespaceImport(binding)) local.set(binding.name.text, '*');
      if (binding && ts.isNamedImports(binding))
        for (const item of binding.elements)
          if (!item.isTypeOnly) local.set(item.name.text, (item.propertyName ?? item.name).text);
    }
    function callee(node: ts.Expression): string | undefined {
      if (ts.isIdentifier(node)) return local.get(node.text);
      if (
        ts.isParenthesizedExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isNonNullExpression(node) ||
        ts.isSatisfiesExpression(node)
      )
        return callee(node.expression);
      if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        const parent = callee(node.expression);
        if (!parent) return;
        const key = ts.isPropertyAccessExpression(node)
          ? node.name.text
          : ts.isStringLiteralLike(node.argumentExpression)
            ? node.argumentExpression.text
            : undefined;
        if (!key) {
          ambiguous = true;
          return;
        }
        return parent === '*' ? key : parent + '.' + key;
      }
    }
    function visit(node: ts.Node): boolean {
      if (
        (ts.isCallExpression(node) || ts.isNewExpression(node)) &&
        callee(node.expression) === target.symbol
      )
        return true;
      return ts.forEachChild(node, visitChild) ?? false;
    }
    function visitChild(node: ts.Node): true | undefined {
      return visit(node) ? true : undefined;
    }
    if (visit(file)) return yes('Import spelling and callee shape agree in ' + path);
  }
  return ambiguous
    ? unknown('Computed member of an imported binding.')
    : no('No matching syntax in a single file.');
};

function inspect(
  { files, target }: Query,
  scriptOnly = false,
  traceLocalValues = true,
  extendedExpressions = true,
): Prediction {
  const inputs = scriptOnly
    ? Object.fromEntries(
        Object.entries(files).map(([name, value]) => {
          if (!name.endsWith('.vue')) return [name, value];
          const { descriptor } = parse(value, { filename: name });
          return [
            name + '.ts',
            [descriptor.script?.content, descriptor.scriptSetup?.content].join('\n'),
          ];
        }),
      )
    : files;
  const inventory = analyzeFiles(inputs, { traceLocalValues, extendedExpressions });
  const site = inventory.entries.find(
    (e) =>
      e.packageName === target.packageName &&
      e.symbol === target.symbol &&
      e.state === 'STATIC_CALL_OBSERVED',
  );
  if (site) return yes(`${site.file}:${site.line}:${site.column} · ${site.method}`);
  const unresolved = inventory.entries.find(
    (e) => e.state === 'UNKNOWN' && [target.packageName, 'UNKNOWN'].includes(e.packageName),
  );
  if (unresolved) return unknown(unresolved.reason);
  const diagnostic = inventory.diagnostics[0];
  return diagnostic
    ? unknown(diagnostic.code + ' · ' + diagnostic.message)
    : no('No matching static call in the inventory.');
}
export const semantic: Procedure = (query) => inspect(query);
export const originalSemantic: Procedure = (query) => inspect(query, false, false, false);
export const initialChallenge: Procedure = (query) => inspect(query, false, true, false);
export const withoutTemplate: Procedure = (query) => inspect(query, true);
export const procedures: Record<Method, Procedure> = { text, ast, semantic };
