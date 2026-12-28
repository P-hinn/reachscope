import ts from 'typescript';
import { valueUse } from '../uses.js';

interface Alias {
  source: ts.Symbol;
  depth: number;
  shallow: boolean;
}

/** Track the minimum depth below which a write or escape invalidates an origin.
 * A shallow copy owns its top-level properties but shares nested objects. */
export function mutationIndex(
  checker: ts.TypeChecker,
  valueAlias: (symbol: ts.Symbol) => ts.Symbol | undefined,
) {
  const assigned = new Set<ts.Symbol>();
  const unsafe = new Map<ts.Symbol, number>();
  const aliases = new Map<ts.Symbol, Alias[]>();
  const queue: ts.Symbol[] = [];
  function invalidate(symbol: ts.Symbol, threshold: number) {
    if ((unsafe.get(symbol) ?? Infinity) <= threshold) return;
    unsafe.set(symbol, threshold);
    queue.push(symbol);
  }
  function bind(name: ts.BindingName, alias: Alias) {
    if (ts.isIdentifier(name)) {
      const s = checker.getSymbolAtLocation(name);
      if (!s) {
        invalidate(alias.source, alias.depth);
        return;
      }
      const list = aliases.get(s) ?? [];
      list.push(alias);
      aliases.set(s, list);
      return;
    }
    for (const element of name.elements) {
      if (!ts.isBindingElement(element)) continue;
      bind(element.name, {
        source: alias.source,
        depth: alias.depth + (element.dotDotDotToken ? 0 : 1),
        shallow: !!element.dotDotDotToken,
      });
    }
  }
  function add(id: ts.Identifier, s: ts.Symbol) {
    const { depth, write, escape, shallowCopy, owner } = valueUse(id, checker);
    if (!write && !escape && !shallowCopy) return;
    // Unresolved external aliases can all point to the checker's unknown symbol.
    // Share an identity only if there is an actual declaration behind it.
    const real = valueAlias(s);
    const source = real?.valueDeclaration ? real : s;
    if (write) {
      if (!depth) assigned.add(s);
      invalidate(source, 0);
      return;
    }
    const spread = ts.isSpreadAssignment(owner) || ts.isSpreadElement(owner);
    const decl = spread ? owner.parent.parent : owner;
    if (
      ts.isVariableDeclaration(decl) &&
      decl.parent.flags & ts.NodeFlags.Const &&
      (!spread || decl.initializer === owner.parent)
    ) {
      bind(decl.name, { source, depth, shallow: spread });
    } else {
      // Passing a module namespace cannot replace its own exported bindings.
      // An exported object may still be mutable. Explicit contradictory writes
      // take the more conservative branch above, even in incomplete programs.
      const namespace = !depth && s.declarations?.some(ts.isNamespaceImport);
      invalidate(source, shallowCopy || namespace ? depth + 1 : depth);
    }
  }
  function propagate() {
    // Decreasing nonnegative thresholds guarantee termination, including cycles.
    for (const symbol of queue) {
      const threshold = unsafe.get(symbol) ?? 0;
      for (const { source, depth, shallow } of aliases.get(symbol) ?? [])
        invalidate(source, depth + Math.max(shallow ? 1 : 0, threshold));
    }
  }
  return { assigned, unsafe, add, propagate };
}
