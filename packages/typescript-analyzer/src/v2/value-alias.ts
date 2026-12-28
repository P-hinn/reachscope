import ts from 'typescript';
import type { Project } from '../project.js';

/**
 * Follow checker aliases one edge at a time. A flattened checker symbol loses
 * the erased edge in `export type * from './table'`. For star exports verify
 * that a value path reaches the same declaration before tracing local objects.
 */
export function valueAliases({ checker, lookup }: Project) {
  const cache = new Map<ts.Symbol, ts.Symbol | undefined>();

  function reaches(source: ts.SourceFile, target: ts.Symbol) {
    const seen = new Set([source]);
    for (const file of seen) {
      if (target.declarations?.some((d) => d.getSourceFile() === file)) return true;
      for (const statement of file.statements) {
        if (
          !ts.isExportDeclaration(statement) ||
          statement.isTypeOnly ||
          statement.exportClause ||
          !statement.moduleSpecifier ||
          !ts.isStringLiteralLike(statement.moduleSpecifier)
        )
          continue;
        const { local } = lookup(statement.moduleSpecifier.text, file);
        if (local) seen.add(local);
      }
    }
    return false;
  }

  function follow(start: ts.Symbol): ts.Symbol | undefined {
    const visited = new Set<ts.Symbol>();
    let current = start;
    while (current.flags & ts.SymbolFlags.Alias) {
      if (visited.has(current) || visited.size >= 80) return;
      visited.add(current);
      const declarations = current.declarations;
      if (!declarations || declarations.some(ts.isTypeOnlyImportOrExportDeclaration)) return;
      const next = checker.getImmediateAliasedSymbol(current);
      if (!next) return;
      for (const d of declarations) {
        const module = ts.isImportSpecifier(d)
          ? d.parent.parent.parent.moduleSpecifier
          : ts.isExportSpecifier(d)
            ? d.parent.parent.moduleSpecifier
            : undefined;
        if (!module || !ts.isStringLiteralLike(module)) continue;
        const { local } = lookup(module.text, d.getSourceFile());
        if (local && !reaches(local, next)) return;
      }
      current = next;
    }
    return current;
  }

  return (symbol: ts.Symbol) => {
    if (!(symbol.flags & ts.SymbolFlags.Alias)) return symbol;
    if (!cache.has(symbol)) cache.set(symbol, follow(symbol));
    return cache.get(symbol);
  };
}
