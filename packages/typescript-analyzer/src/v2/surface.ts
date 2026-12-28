import ts from 'typescript';
import { compareText } from '@reachscope/shared';
import { createProject } from '../project.js';
import { localTypes, typeChanges, type TypeEvidence } from './type-evidence.js';

const print = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
function declarationModule(source: string) {
  const p = createProject({ 'api.d.ts': source }, {});
  const file = p.program.getSourceFile('/project/api.d.ts');
  if (!file || p.program.getSyntacticDiagnostics(file).length)
    throw new Error('Invalid declaration syntax');
  const mod = p.checker.getSymbolAtLocation(file);
  if (!mod) throw new Error('Expected an external declaration module with exports');
  for (const line of file.statements)
    if (ts.isExportDeclaration(line) && line.moduleSpecifier)
      throw new Error('External re-exports require a self-contained declaration file');
  const exports = [...p.checker.getExportsOfModule(mod)];
  const assignment = mod.exports?.get(ts.InternalSymbolName.ExportEquals);
  if (assignment) exports.push(assignment);
  return { p, file, exports: new Map(exports.map((symbol) => [symbol.name, symbol])) };
}

function surface(
  { p, file, exports }: ReturnType<typeof declarationModule>,
  other: ReadonlyMap<string, ts.Symbol>,
) {
  const show = (node: ts.Node) =>
    node.kind >= ts.SyntaxKind.FirstKeyword && node.kind <= ts.SyntaxKind.LastKeyword
      ? node.getText(file)
      : print.printNode(ts.EmitHint.Unspecified, node, file);
  const { types, references } = localTypes(
    file,
    p.checker,
    structuralKey(p.checker, file, new Map()),
  );
  const entries = new Map(
    Array.from(exports.values(), (s) => {
      // Added and removed exports only need the human-readable declaration.
      const compare = other.has(s.name);
      const depends = new Map<ChangeCode, Set<string>>();
      function dependency(code: ChangeCode, node?: ts.Node) {
        if (compare && node && types.size) depends.set(code, references(node, depends.get(code)));
      }
      const target = s.flags & ts.SymbolFlags.Alias ? p.checker.getAliasedSymbol(s) : s;
      const declarations = target.declarations;
      if (!declarations?.length) throw new Error('Unresolved declaration for ' + s.name);
      const erased =
        !!(target.flags & ts.SymbolFlags.Value) &&
        s.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration);

      const normalized = declarations.map((d) => {
        const variable = ts.isVariableDeclaration(d)
          ? d.parent.flags & ts.NodeFlags.Const
            ? 'const'
            : d.parent.flags & ts.NodeFlags.Let
              ? 'let'
              : 'var'
          : undefined;
        const modifiers = {
          ...(erased ? { typeOnly: true } : {}),
          ...(variable ? { variable } : {}),
        };
        let fn: ts.Declaration | ts.TypeNode = d;
        if (ts.isVariableDeclaration(d) && d.type) {
          let type = d.type;
          while (ts.isParenthesizedTypeNode(type)) type = type.type;
          if (ts.isFunctionTypeNode(type)) fn = type;
        }
        const keys = compare ? new Map<ts.Symbol, string>() : undefined;
        function identify(name: ts.BindingName, id: string) {
          if (!keys || !ts.isIdentifier(name)) return;
          const symbol = p.checker.getSymbolAtLocation(name);
          if (symbol) keys.set(symbol, id);
        }
        if (ts.isVariableDeclaration(d)) identify(d.name, 'binding');
        const key = keys && structuralKey(p.checker, file, keys);
        if (!ts.isFunctionDeclaration(fn) && !ts.isFunctionTypeNode(fn)) {
          dependency('SHAPE_CHANGED', d);
          const display = { ...modifiers, shape: show(d) };
          return { display, key: key ? { ...modifiers, shape: key(d) } : display };
        }
        const callable = fn;
        for (const param of callable.typeParameters ?? []) dependency('GENERICS_CHANGED', param);
        for (const param of callable.parameters) dependency('PARAMETERS_CHANGED', param.type);
        dependency('RETURN_CHANGED', callable.type);
        callable.typeParameters?.forEach((param, i) => identify(param.name, 'generic-' + i));
        callable.parameters.forEach((param, i) => identify(param.name, 'parameter-' + i));
        const signature = (render: (node: ts.Node) => string) => ({
          ...modifiers,
          generics: callable.typeParameters?.map(render) ?? [],
          parameters: callable.parameters.map((param) => ({
            ...(ts.isIdentifier(param.name) && param.name.text === 'this'
              ? { receiver: true }
              : {}),
            rest: !!param.dotDotDotToken,
            optional: !!param.questionToken,
            type: param.type ? render(param.type) : 'UNKNOWN',
          })),
          returns: callable.type ? render(callable.type) : 'UNKNOWN',
        });
        const display = signature(show);
        return { display, key: key ? signature(key) : display };
      });
      return [
        s.name,
        {
          value: !!(target.flags & ts.SymbolFlags.Value) && !erased,
          depends,
          signatures: normalized.map((d) => d.display),
          keys: normalized.map((d) => d.key),
        },
      ] as const;
    }),
  );
  return { entries, types };
}

/** Compare bound identifiers by their role while preserving names in public reports.
 * Include tokens and tree structure. Dropping parentheses in plain text would
 * conflate e.g. (A | B)[] with A | B[]. String literals use their decoded value. */
function structuralKey(
  checker: ts.TypeChecker,
  file: ts.SourceFile,
  roles: ReadonlyMap<ts.Symbol, string>,
) {
  const bound = new Map<ts.Symbol, string>();
  function visit(node: ts.Node, depth = 0): unknown {
    function bind(name: ts.BindingName, id: string) {
      if (!ts.isIdentifier(name) || name.text === 'this') return;
      const symbol = checker.getSymbolAtLocation(name);
      if (symbol) bound.set(symbol, depth + '-' + id);
    }
    if (
      ts.isFunctionLike(node) ||
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node)
    ) {
      depth++;
      node.typeParameters?.forEach((t, i) => bind(t.name, 'generic-' + i));
      if (ts.isFunctionLike(node))
        node.parameters.forEach((p, i) => {
          if (!ts.isParameterPropertyDeclaration(p, node)) bind(p.name, 'parameter-' + i);
        });
    }
    if (ts.isParenthesizedTypeNode(node)) return visit(node.type, depth);
    if (node.kind >= ts.SyntaxKind.FirstKeyword && node.kind <= ts.SyntaxKind.LastKeyword)
      return node.kind;
    if (ts.isIdentifier(node)) {
      const symbol = roles.size || bound.size ? checker.getSymbolAtLocation(node) : undefined;
      const role = symbol && (bound.get(symbol) ?? roles.get(symbol));
      return role ? ['bound', role] : [node.kind, node.text];
    }
    if (ts.isStringLiteral(node)) return [node.kind, node.text];
    const children = node.getChildren(file).filter((child) => !ts.isJSDoc(child));
    return [
      node.kind,
      children.length ? children.map((child) => visit(child, depth)) : node.getText(file),
    ];
  }
  return (node: ts.Node) => JSON.stringify(visit(node));
}

type ValueCode = 'VALUE_EXPORT_REMOVED' | 'VALUE_EXPORT_ADDED';
type ChangeCode =
  | 'REMOVED_EXPORT'
  | 'ADDED_EXPORT'
  | ValueCode
  | 'OVERLOADS_CHANGED'
  | 'PARAMETERS_CHANGED'
  | 'RETURN_CHANGED'
  | 'GENERICS_CHANGED'
  | 'SHAPE_CHANGED';
// Preserve the original discriminants and optional fields even when the
// internal compiler representation changes.
type Definition = { variable?: string; typeOnly?: boolean } & (
  | { shape: string; generics?: never; parameters?: never; returns?: never }
  | {
      shape?: never;
      generics: string[];
      parameters: { rest: boolean; optional: boolean; type: string; receiver?: boolean }[];
      returns: string;
    }
);
export interface DetailedApiChange {
  symbol: string;
  code: ChangeCode;
  before: Definition[] | null;
  after: Definition[] | null;
  typeEvidence?: TypeEvidence[];
  valueChange?: { code: ValueCode; shapeAlsoChanged: boolean };
}
export interface ApiChange extends DetailedApiChange {
  code: Exclude<ChangeCode, ValueCode>;
}

/** Request separate rows for changes to runtime value availability. */
export function compareApi(
  before: string,
  after: string,
  options: { valueExports: boolean },
): DetailedApiChange[];
/** The two-argument API keeps its original codes, including SHAPE_CHANGED. */
export function compareApi(before: string, after: string): ApiChange[];
export function compareApi(
  before: string,
  after: string,
  options?: { valueExports: boolean },
): DetailedApiChange[] {
  const previous = declarationModule(before);
  const current = declarationModule(after);
  const { entries: old, types: previousTypes } = surface(previous, current.exports);
  const { entries: next, types: currentTypes } = surface(current, previous.exports);
  const witnesses = typeChanges(previousTypes, currentTypes);
  return [...new Set([...old.keys(), ...next.keys()])].sort(compareText).flatMap((symbol) => {
    const a = old.get(symbol),
      b = next.get(symbol);
    const codes = new Set<ChangeCode>();
    const indirect = new Map<ChangeCode, TypeEvidence[]>();
    let valueCode: ValueCode | undefined;
    if (!a) codes.add('ADDED_EXPORT');
    else if (!b) codes.add('REMOVED_EXPORT');
    else {
      if (a.value !== b.value) {
        valueCode = b.value ? 'VALUE_EXPORT_ADDED' : 'VALUE_EXPORT_REMOVED';
        if (options?.valueExports) codes.add(valueCode);
      }
      if (a.keys.length !== b.keys.length)
        codes.add(
          [...a.keys, ...b.keys].some((v) => 'shape' in v) ? 'SHAPE_CHANGED' : 'OVERLOADS_CHANGED',
        );
      a.keys.forEach((v, i) => {
        const w = b.keys[i];
        if (!w) return;
        if (v.variable !== w.variable) codes.add('SHAPE_CHANGED');
        if ('shape' in v || 'shape' in w) {
          if (!('shape' in v) || !('shape' in w) || v.shape !== w.shape) codes.add('SHAPE_CHANGED');
          return;
        }
        if (
          v.parameters.length !== w.parameters.length ||
          v.parameters.some((param, j) => {
            const other = w.parameters[j];
            return (
              !other ||
              param.type !== other.type ||
              param.rest !== other.rest ||
              param.optional !== other.optional ||
              param.receiver !== other.receiver
            );
          })
        )
          codes.add('PARAMETERS_CHANGED');
        if (
          v.generics.length !== w.generics.length ||
          v.generics.some((type, j) => type !== w.generics[j])
        )
          codes.add('GENERICS_CHANGED');
        if (v.returns !== w.returns) codes.add('RETURN_CHANGED');
      });
      for (const [code, beforeRefs] of a.depends) {
        const afterRefs = b.depends.get(code);
        const evidence: TypeEvidence[] = [];
        for (const ref of beforeRefs) {
          const witness = witnesses.get(ref);
          // A changed type name already differs in the printed signature.
          if (witness && afterRefs?.has(ref)) evidence.push(witness);
        }
        if (evidence.length) {
          codes.add(code);
          indirect.set(code, evidence);
        }
      }
    }
    const valueChange =
      valueCode && !options?.valueExports
        ? { code: valueCode, shapeAlsoChanged: codes.has('SHAPE_CHANGED') }
        : undefined;
    if (valueChange) codes.add('SHAPE_CHANGED');
    return [...codes].map((code) => {
      const typeEvidence = indirect.get(code);
      return {
        symbol,
        code,
        ...(typeEvidence ? { typeEvidence } : {}),
        ...(code === 'SHAPE_CHANGED' && valueChange ? { valueChange } : {}),
        before: a?.signatures ?? null,
        after: b?.signatures ?? null,
      };
    });
  });
}
