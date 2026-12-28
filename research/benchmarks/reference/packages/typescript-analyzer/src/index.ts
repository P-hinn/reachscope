import { isBuiltin } from 'node:module';
import ts from 'typescript';
import {
  canonicalJson,
  compareText,
  inventorySchema,
  UNKNOWN,
  type Diagnostic,
  type Entry,
  type Inventory,
  type Location,
} from '@reachscope/shared';
import {
  createProject,
  location,
  readProject,
  type AnalyzeOptions,
  type FileSet,
  type MappedOffset,
  type Project,
} from './project.js';
import { createResolver, unwrap, type Binding } from './resolve.js';

export {
  lineStarts,
  location,
  type AnalyzeOptions,
  type FileSet,
  type MappedOffset,
  type Projection,
} from './project.js';

function standalone(node: ts.Expression): boolean {
  let cursor: ts.Node = node;
  while (
    ts.isParenthesizedExpression(cursor.parent) ||
    ts.isAsExpression(cursor.parent) ||
    ts.isSatisfiesExpression(cursor.parent) ||
    ts.isNonNullExpression(cursor.parent) ||
    ts.isAwaitExpression(cursor.parent) ||
    ts.isTypeAssertionExpression(cursor.parent)
  )
    cursor = cursor.parent;
  const parent = cursor.parent;
  if (
    (ts.isCallExpression(parent) ||
      ts.isNewExpression(parent) ||
      ts.isPropertyAccessExpression(parent) ||
      ts.isElementAccessExpression(parent)) &&
    parent.expression === cursor
  )
    return false;
  if (ts.isShorthandPropertyAssignment(parent)) return true;
  if ('name' in parent && parent.name === cursor) return false;
  return (
    !ts.isBindingElement(parent) && !ts.isExportSpecifier(parent) && !ts.isQualifiedName(parent)
  );
}

const templateGlobals = new Set([
  'undefined',
  'NaN',
  'Infinity',
  'Math',
  'Date',
  'Array',
  'Object',
  'Boolean',
  'String',
  'Number',
  'JSON',
  'Intl',
  'Map',
  'Set',
  'BigInt',
  'RegExp',
  'console',
  'parseInt',
  'parseFloat',
  'isFinite',
  'isNaN',
  'decodeURIComponent',
  'encodeURIComponent',
]);

function inspect(project: Project) {
  const entries = [...project.declarations];
  const { checker, diagnostics } = project;
  const resolver = createResolver(project);
  for (const source of project.sources) {
    const doc = project.docs.get(source.fileName);
    if (!doc) continue;
    const point = (offset: number): (Location & { mapping?: MappedOffset }) | undefined => {
      const mapping = doc.projection?.map(offset);
      if (doc.projection && !mapping) return;
      return {
        ...location(doc.file, doc.lines, mapping?.offset ?? offset),
        ...(mapping ? { mapping } : {}),
      };
    };
    function warn(node: ts.Node, code: string, message: string) {
      const place = point(node.getStart(source));
      if (place)
        diagnostics.push({
          file: place.file,
          line: place.line,
          column: place.column,
          code,
          message,
        });
    }
    for (const diagnostic of project.program.getSyntacticDiagnostics(source)) {
      const place = point(diagnostic.start ?? 0);
      if (place)
        diagnostics.push({
          file: place.file,
          line: place.line,
          column: place.column,
          code: 'TS' + diagnostic.code,
          message: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '),
        });
    }
    function emit(
      node: ts.Node,
      target: Binding | undefined,
      state: Entry['state'],
      kind: Entry['kind'],
      explanation: string,
    ) {
      const place = point(node.getStart(source));
      if (!place) return;
      const { mapping, ...position } = place;
      if (target?.factoryResult && state === 'REFERENCED') return;
      let root: ts.Node = node;
      if (mapping?.method === 'vue-template') {
        if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
          root = node.parent;
        if (
          ts.isElementAccessExpression(node.parent) &&
          node.parent.argumentExpression === node &&
          state === 'STATIC_CALL_OBSERVED'
        )
          root = node.parent;
        while (ts.isPropertyAccessExpression(root) || ts.isElementAccessExpression(root))
          root = root.expression;
        if (ts.isIdentifier(root) && doc?.projection?.hiddenBindings?.includes(root.text)) {
          const decl = checker.getSymbolAtLocation(root)?.declarations?.[0];
          if (decl && doc.projection.map(decl.getStart(source))?.method === 'vue-script') {
            warn(
              root,
              'HIDDEN_TEMPLATE_BINDING',
              'Module binding is not exposed to the template: ' + root.text,
            );
            target = {
              packageName: UNKNOWN,
              symbol: root.text,
              specifier: UNKNOWN,
              uncertain: 'Module binding is not exposed by component options.',
            };
          }
        }
      }
      if (!target) {
        if (
          mapping?.method === 'vue-template' &&
          ts.isIdentifier(root) &&
          !checker.getSymbolAtLocation(root) &&
          !(project.extended
            ? [
                '$attrs',
                '$emit',
                '$slots',
                '$refs',
                '$el',
                '$data',
                '$props',
                '$options',
                '$parent',
                '$root',
                '$nextTick',
                '$watch',
                '$forceUpdate',
                '$event',
              ].includes(root.text)
            : root.text.startsWith('$')) &&
          !templateGlobals.has(root.text)
        ) {
          warn(root, 'UNRESOLVED_TEMPLATE', 'No static binding for ' + root.text);
          target = {
            packageName: UNKNOWN,
            symbol: root.text,
            specifier: UNKNOWN,
            uncertain: 'No verified binding in the component scope.',
          };
        } else return;
      }
      if (target.namespace && !target.uncertain) return;
      const typeOnly = kind === 'type' || target.typeOnly;
      const uncertain =
        target.uncertain ??
        (target.pendingImport && state === 'STATIC_CALL_OBSERVED'
          ? 'An unawaited dynamic import is a Promise, not a package function.'
          : typeOnly && state === 'STATIC_CALL_OBSERVED'
            ? 'A type-only binding cannot establish a value call.'
            : undefined);
      const limitations = uncertain
        ? [uncertain]
        : typeOnly
          ? ['Type-only evidence has no runtime implication.']
          : ['Static binding only. Runtime dispatch and execution were not observed.'];
      entries.push({
        ...position,
        packageName: target.packageName,
        symbol: target.symbol,
        specifier: target.specifier,
        state: uncertain ? 'UNKNOWN' : state,
        kind: uncertain ? 'dynamic' : typeOnly ? 'type' : mapping?.component ? 'component' : kind,
        method: mapping?.method ?? 'typescript-checker',
        confidence: uncertain ? 'UNKNOWN' : mapping?.component ? 'MEDIUM' : 'HIGH',
        reason:
          uncertain ??
          (mapping?.component ? 'Component tag maps to a script binding.' : explanation),
        limitations,
      });
    }
    function checkModule(specifier: ts.StringLiteralLike) {
      if (isBuiltin(specifier.text)) return;
      const { local, external } = project.lookup(specifier.text, source);
      if (!local && !external)
        warn(specifier, 'UNRESOLVED_MODULE', 'No local source for ' + specifier.text);
    }
    function visit(node: ts.Node): void {
      if (ts.isQualifiedName(node)) {
        emit(
          node.right,
          resolver.resolveType(node),
          'REFERENCED',
          'type',
          'Qualified type reference through a namespace.',
        );
        return;
      }
      if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
        const mod = node.moduleSpecifier;
        checkModule(mod);
        const clause = node.importClause;
        if (!clause)
          emit(
            mod,
            resolver.imported(mod.text, source, '*'),
            'IMPORTED',
            'import',
            'Side-effect import.',
          );
        if (clause?.name)
          emit(clause.name, resolver.resolve(clause.name), 'IMPORTED', 'import', 'Default import.');
        const named = clause?.namedBindings;
        if (named && ts.isNamespaceImport(named))
          emit(named.name, resolver.resolve(named.name), 'IMPORTED', 'import', 'Namespace import.');
        if (named && ts.isNamedImports(named))
          for (const item of named.elements)
            emit(
              item.name,
              resolver.resolve(item.name),
              'IMPORTED',
              'import',
              'Named import resolved through its declaration.',
            );
        return;
      }
      if (ts.isImportEqualsDeclaration(node)) {
        emit(
          node.name,
          resolver.resolve(node.name),
          'IMPORTED',
          'import',
          'TypeScript import assignment.',
        );
        return;
      }
      if (ts.isExportDeclaration(node)) {
        const mod = node.moduleSpecifier;
        if (mod && ts.isStringLiteralLike(mod)) checkModule(mod);
        if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const item of node.exportClause.elements) {
            const original = item.propertyName ?? item.name;
            const binding =
              mod && ts.isStringLiteralLike(mod)
                ? resolver.imported(
                    mod.text,
                    source,
                    original.text,
                    node.isTypeOnly || item.isTypeOnly,
                  )
                : ts.isIdentifier(original)
                  ? resolver.resolve(original)
                  : undefined;
            emit(
              item.name,
              binding,
              'IMPORTED',
              node.isTypeOnly || item.isTypeOnly ? 'type' : 're-export',
              'Export forwarded through this module.',
            );
          }
        } else if (mod && ts.isStringLiteralLike(mod)) {
          emit(
            mod,
            resolver.imported(mod.text, source, '*', node.isTypeOnly),
            'IMPORTED',
            're-export',
            'Re-export of a module namespace.',
          );
        }
        return;
      }
      if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        const loader = ts.isCallExpression(node) && resolver.load(node);
        if (loader) {
          const arg = node.arguments?.[0];
          if (arg && ts.isStringLiteralLike(arg)) checkModule(arg);
          emit(
            node,
            resolver.resolve(node),
            'IMPORTED',
            'import',
            'Static module loader expression.',
          );
        } else {
          const callee = unwrap(node.expression);
          const site = ts.isPropertyAccessExpression(callee)
            ? callee.name
            : ts.isElementAccessExpression(callee)
              ? callee.argumentExpression
              : callee;
          emit(
            site,
            resolver.resolve(callee),
            'STATIC_CALL_OBSERVED',
            ts.isNewExpression(node) ? 'construct' : 'call',
            'Callee resolves to a library binding.',
          );
        }
      } else if (
        (ts.isIdentifier(node) ||
          ts.isPropertyAccessExpression(node) ||
          ts.isElementAccessExpression(node)) &&
        standalone(node)
      ) {
        const type = ts.isPartOfTypeNode(node) || ts.isTypeQueryNode(node.parent);
        const site = ts.isPropertyAccessExpression(node) ? node.name : node;
        emit(
          site,
          resolver.resolve(node),
          'REFERENCED',
          type ? 'type' : 'reference',
          'Reference resolves to a library binding.',
        );
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  const observed = new Set(
    entries
      .filter(
        (e) =>
          ['REFERENCED', 'STATIC_CALL_OBSERVED', 'UNKNOWN'].includes(e.state) && e.kind !== 'type',
      )
      .map((e) => e.packageName),
  );
  for (const item of project.declarations) {
    if (!observed.has(item.packageName))
      entries.push({
        ...item,
        state: 'NOT_OBSERVED',
        kind: 'absence',
        method: 'coverage',
        confidence: 'LOW',
        reason: 'No value reference observed for this declaration in the scanned sources.',
        limitations: ['Dynamic access, skipped files and unresolved imports can hide usage.'],
      });
  }
  return entries;
}

function stable<T extends Location>(items: T[]): T[] {
  const unique = new Map(items.map((item) => [canonicalJson(item), item]));
  return [...unique.values()].sort(
    (a, b) =>
      compareText(a.file, b.file) ||
      a.line - b.line ||
      a.column - b.column ||
      compareText(canonicalJson(a), canonicalJson(b)),
  );
}

function inventory(files: FileSet, options: AnalyzeOptions, diagnostics: Diagnostic[]): Inventory {
  options.progress?.('Resolving modules and scopes');
  const project = createProject(files, options);
  options.progress?.('Inspecting API bindings');
  const entries = inspect(project);
  return inventorySchema.parse({
    schemaVersion: 1,
    files: project.sources
      .flatMap((source) => project.docs.get(source.fileName)?.file ?? [])
      .sort(compareText),
    entries: stable(entries),
    diagnostics: stable([...diagnostics, ...project.diagnostics]),
  });
}

/** Analyze a static file map. Keys must be relative to a single project root. */
export function analyzeFiles(files: FileSet, options: AnalyzeOptions = {}): Inventory {
  return inventory(files, options, []);
}

/** Discover a local tree without emitting files or evaluating any project logic. */
export function analyzeProject(folder: string, options: AnalyzeOptions = {}): Inventory {
  options.progress?.('Reading project sources');
  const { files, diagnostics } = readProject(folder, options);
  return inventory(files, options, diagnostics);
}
