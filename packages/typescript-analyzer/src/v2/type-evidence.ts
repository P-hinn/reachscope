import ts from 'typescript';
import { compareText } from '@reachscope/shared';

type Position = { line: number; column: number };
interface Definition {
  parts: { key: string; position: Position }[];
  references: Set<string>;
}

export interface TypeEvidence {
  reference: string;
  changed: string;
  before: Position | null;
  after: Position | null;
}

/** Index file-local named types by checker identity. A property key or a shadowing
 * type parameter with the same spelling does not introduce a dependency. */
export function localTypes(
  file: ts.SourceFile,
  checker: ts.TypeChecker,
  key: (node: ts.Node) => string,
) {
  const names = new Map<ts.Symbol, string>();
  const types = new Map<string, Definition>();
  const declarations = file.statements.filter(
    (node) =>
      ts.isInterfaceDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEnumDeclaration(node),
  );
  for (const d of declarations) {
    if (!d.name) continue;
    const symbol = checker.getSymbolAtLocation(d.name);
    if (symbol) names.set(symbol, d.name.text);
  }
  function references(node: ts.Node, result = new Set<string>()) {
    function visit(n: ts.Node) {
      const target = ts.isTypeReferenceNode(n)
        ? n.typeName
        : ts.isExpressionWithTypeArguments(n)
          ? n.expression
          : ts.isTypeQueryNode(n)
            ? n.exprName
            : undefined;
      if (target && ts.isIdentifier(target)) {
        const symbol = checker.getSymbolAtLocation(target);
        const name = symbol && names.get(symbol);
        if (name) result.add(name);
      }
      n.forEachChild(visit);
    }
    if (names.size) visit(node);
    return result;
  }

  for (const d of declarations) {
    if (!d.name) continue;
    const name = d.name.text;
    const def: Definition = types.get(name) ?? { parts: [], references: new Set<string>() };
    const pos = file.getLineAndCharacterOfPosition(d.name.getStart(file));
    def.parts.push({ key: key(d), position: { line: pos.line + 1, column: pos.character + 1 } });
    references(d, def.references);
    types.set(name, def);
  }
  return { types, references };
}

/** Propagate the nearest changed declaration through reverse edges. Each type
 * enters the worklist once, even in a cycle or a diamond of recursive aliases. */
export function typeChanges(old: Map<string, Definition>, next: Map<string, Definition>) {
  const reverse = new Map<string, Set<string>>();
  const witnesses = new Map<string, TypeEvidence>();
  for (const name of [...new Set([...old.keys(), ...next.keys()])].sort(compareText)) {
    const a = old.get(name),
      b = next.get(name);
    const n = Math.max(a?.parts.length ?? 0, b?.parts.length ?? 0);
    for (let i = 0; i < n; i++) {
      const left = a?.parts[i],
        right = b?.parts[i];
      if (left?.key === right?.key) continue;
      witnesses.set(name, {
        reference: name,
        changed: name,
        before: left?.position ?? null,
        after: right?.position ?? null,
      });
      break;
    }
    for (const def of [a, b])
      for (const ref of def?.references ?? []) {
        const edges = reverse.get(ref) ?? new Set<string>();
        edges.add(name);
        reverse.set(ref, edges);
      }
  }
  for (const [name, witness] of witnesses) {
    for (const ref of reverse.get(name) ?? []) {
      if (!witnesses.has(ref)) witnesses.set(ref, { ...witness, reference: ref });
    }
  }
  return witnesses;
}
