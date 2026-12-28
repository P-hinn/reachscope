import { readdirSync, readFileSync, statSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { join, posix } from 'node:path';
import ts from 'typescript';
import { configDirectory, configRank, preferConfig } from './configuration.js';
import { outputSources, exportTargets } from './workspace.js';
import {
  compareText,
  messageOf,
  type Diagnostic,
  type Entry,
  type Location,
  UNKNOWN,
} from '@reachscope/shared';

const root = '/project';
const script = /\.[cm]?[jt]sx?$/i;
const declaration = /\.d\.[cm]?ts$/i;
const config = /(?:^|\/)[jt]sconfig(?:\.[^/]+)?\.json$/i;
const ignored = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'vendor',
  'out',
  'target',
  'generated',
]);
export interface MappedOffset {
  offset: number;
  method: 'vue-script' | 'vue-template';
  component?: boolean;
}
export interface Projection {
  hiddenBindings?: readonly string[];
  text: string;
  map: (offset: number) => MappedOffset | undefined;
  diagnostics: Diagnostic[];
  jsx?: boolean;
}
export interface AnalyzeOptions {
  /** Disable the experimental local value propagation for the original benchmark control. */
  traceLocalValues?: boolean;
  /** Reproduce the first stress trial by disabling extended expression resolution. */
  extendedExpressions?: boolean;
  projectVue?: (path: string, source: string) => Projection;
  projectSvelte?: (path: string, source: string) => Projection;
  /** Retain explicit imports of these unresolved virtual modules as unknown evidence. */
  virtualModules?: readonly string[];
  exclude?: readonly string[];
  progress?: (step: string) => void;
}
export type FileSet = Readonly<Record<string, string>>;
interface Document {
  file: string;
  projection?: Projection;
  lines: number[];
}

export function lineStarts(text: string): number[] {
  const lines = [0];
  for (const match of text.matchAll(/\r\n|[\n\r\u2028\u2029]/g))
    lines.push(match.index + match[0].length);
  return lines;
}
export function location(file: string, lines: number[], offset: number): Location {
  let start = 0,
    end = lines.length;
  while (start + 1 < end) {
    const mid = (start + end) >>> 1;
    if ((lines[mid] ?? 0) <= offset) start = mid;
    else end = mid;
  }
  return { file, line: start + 1, column: offset - (lines[start] ?? 0) + 1 };
}

export function point(
  doc: Document,
  offset: number,
): (Location & { mapping?: MappedOffset }) | undefined {
  const mapping = doc.projection?.map(offset);
  if (doc.projection && !mapping) return;
  return {
    ...location(doc.file, doc.lines, mapping?.offset ?? offset),
    ...(mapping ? { mapping } : {}),
  };
}

export function readProject(
  folder: string,
  options: AnalyzeOptions,
): { files: FileSet; diagnostics: Diagnostic[] } {
  if (!statSync(folder).isDirectory()) throw new Error('Expected a project directory');
  const files: Record<string, string> = Object.create(null);
  const diagnostics: Diagnostic[] = [];
  function warn(file: string, error: unknown) {
    diagnostics.push({ file, line: 1, column: 1, code: 'READ_ERROR', message: messageOf(error) });
  }
  function visit(path: string) {
    let children;
    try {
      children = readdirSync(join(folder, path), { withFileTypes: true });
    } catch (error) {
      if (!path) throw error;
      warn(path, error);
      return;
    }
    for (const item of children.sort((a, b) => compareText(a.name, b.name))) {
      const file = posix.join(path, item.name);
      if (
        item.name.startsWith('.') ||
        ignored.has(item.name) ||
        item.isSymbolicLink() ||
        options.exclude?.some((pattern) => posix.matchesGlob(file, pattern))
      )
        continue;
      if (item.isDirectory()) {
        visit(file);
        continue;
      }
      if (
        !item.isFile() ||
        (!script.test(file) &&
          !file.endsWith('.vue') &&
          !file.endsWith('.json') &&
          !(options.projectSvelte && file.endsWith('.svelte'))) ||
        /(?:package-lock|npm-shrinkwrap)\.json$/.test(file)
      )
        continue;
      try {
        const absolute = join(folder, file);
        if (statSync(absolute).size > 8 * 1024 * 1024)
          throw new Error('File exceeds the 8 MiB analysis limit');
        files[file] = readFileSync(absolute, 'utf8');
      } catch (error) {
        warn(file, error);
      }
    }
  }
  visit('');
  return { files, diagnostics };
}

export function packageOf(specifier: string): string | undefined {
  if (specifier.startsWith('@') && !/^@[^/]+\/[^/]+/.test(specifier)) return;
  if (!specifier || isBuiltin(specifier) || /^[./#\\]|^[\w+.-]+:/.test(specifier)) return;
  return specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');
}

function parseManifest(
  file: string,
  text: string,
  diagnostics: Diagnostic[],
  declarations: Entry[],
) {
  const tree = ts.parseJsonText(file, text);
  const parsed = ts.parseConfigFileTextToJson(file, text);
  const data: unknown = parsed.config;
  if (parsed.error || !data || typeof data !== 'object' || Array.isArray(data)) {
    diagnostics.push({
      file,
      line: 1,
      column: 1,
      code: 'INVALID_MANIFEST',
      message: 'Cannot parse package.json',
    });
    return;
  }
  const object = tree.statements[0];
  const lines = lineStarts(text);
  if (
    object &&
    ts.isExpressionStatement(object) &&
    ts.isObjectLiteralExpression(object.expression)
  ) {
    for (const field of object.expression.properties) {
      if (
        !ts.isPropertyAssignment(field) ||
        !ts.isStringLiteral(field.name) ||
        !ts.isObjectLiteralExpression(field.initializer)
      )
        continue;
      const section = field.name.text;
      if (
        !['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].includes(
          section,
        )
      )
        continue;
      for (const item of field.initializer.properties) {
        if (!ts.isPropertyAssignment(item) || !ts.isStringLiteral(item.name)) continue;
        const alias = item.name.text;
        const range =
          ts.isStringLiteral(item.initializer) && item.initializer.text
            ? item.initializer.text
            : UNKNOWN;
        const packageName = range.match(/^npm:((?:@[^/]+\/)?[^@]+)(?:@|$)/)?.[1] ?? alias;
        if (!packageName) continue;
        declarations.push({
          ...location(file, lines, item.name.getStart(tree) + 1),
          packageName,
          symbol: '*',
          state: 'DEPENDENCY_DECLARED',
          kind: 'declaration',
          method: 'manifest',
          confidence: 'HIGH',
          reason: 'Listed in ' + section,
          limitations: ['A declared range does not identify an installed version.'],
          declaredRange: range,
          specifier: alias,
        });
      }
    }
  }
  return data as Record<string, unknown>;
}

type Owner = { name: string; explicit: boolean } | { conflict: string };

/** Index declarations once, then walk only the importing file's ancestors. */
function manifestOwners(declarations: readonly Entry[], diagnostics: Diagnostic[]) {
  const folders = new Map<string, Map<string, Owner>>();
  for (const d of declarations) {
    if (!d.specifier) continue;
    const directory = posix.join(root, posix.dirname(d.file));
    const owners = folders.get(directory) ?? new Map<string, Owner>();
    folders.set(directory, owners);
    const previous = owners.get(d.specifier);
    if (previous && 'conflict' in previous) continue;
    if (previous && previous.name !== d.packageName) {
      const conflict = 'Conflicting package identities for ' + d.specifier + ' in ' + d.file;
      diagnostics.push({
        file: d.file,
        line: d.line,
        column: d.column,
        code: 'CONFLICTING_DEPENDENCY',
        message: conflict,
      });
      owners.set(d.specifier, { conflict });
    } else
      owners.set(d.specifier, {
        name: d.packageName,
        explicit: !!(previous?.explicit || d.declaredRange?.startsWith('npm:')),
      });
  }
  return (source: string, specifier: string) => {
    if (!folders.size) return;
    let directory = posix.dirname(source);
    while (directory === root || directory.startsWith(root + '/')) {
      const owner = folders.get(directory)?.get(specifier);
      if (owner) return owner;
      directory = posix.dirname(directory);
    }
  };
}

function compilerOptions(): ts.CompilerOptions {
  return {
    target: ts.ScriptTarget.Latest,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    allowJs: true,
    allowImportingTsExtensions: true,
    noLib: true,
    types: [],
    noEmit: true,
    skipLibCheck: true,
    moduleDetection: ts.ModuleDetectionKind.Force,
  };
}

/** Use the same compiler substitutions for preprocessed edges and full programs. */
export function moduleTarget(files: FileSet, rootManifest?: string) {
  const options = compilerOptions();
  const prefix = root + '/';
  const readFile = (name: string) => {
    const file = posix.normalize(name);
    if (!file.startsWith(prefix)) return;
    const relative = file.slice(prefix.length);
    if (rootManifest !== undefined && relative === 'package.json') return rootManifest;
    return Object.hasOwn(files, relative) ? files[relative] : undefined;
  };
  const host: ts.ModuleResolutionHost = {
    readFile,
    fileExists: (path) => readFile(path) !== undefined,
  };
  // This cache is local to one update. A new file can shadow an existing target.
  const cache = ts.createModuleResolutionCache(root, (name) => name, options);
  return (file: string, specifier: string) => {
    const found = ts.resolveModuleName(specifier, prefix + file, options, host, cache)
      .resolvedModule?.resolvedFileName;
    return found?.startsWith(prefix) ? found.slice(prefix.length) : undefined;
  };
}

export function createProject(files: FileSet, options: AnalyzeOptions) {
  const docs = new Map<string, Document>();
  const contents = new Map<string, string>();
  const workspace = new Map<string, { dir: string; targets: string[]; exports: unknown }>();
  const duplicateNames = new Map<string, string>();
  const declarations: Entry[] = [];
  const diagnostics: Diagnostic[] = [];
  const names: string[] = [];
  const originalSources = new Map<string, string>();
  const virtualSources = new Map<string, string>();
  for (const raw of Object.keys(files).sort(compareText)) {
    const content = files[raw];
    if (content === undefined) continue;
    const file = posix.normalize(raw.replaceAll('\\', '/'));
    if (
      file === '..' ||
      file.startsWith('../') ||
      posix.isAbsolute(file) ||
      /^[A-Za-z]:/.test(file)
    )
      throw new Error('Expected a relative in-memory file path');
    const path = posix.join(root, file);
    if (contents.has(path)) throw new Error('Duplicate normalized project path: ' + file);
    if (file.endsWith('.json')) {
      contents.set(path, content);
      if (posix.basename(file) === 'package.json') {
        const manifest = parseManifest(file, content, diagnostics, declarations);
        if (manifest && typeof manifest.name === 'string') {
          const targets = [
            manifest.source,
            manifest.types,
            manifest.module,
            manifest.main,
            'src/index.ts',
            'index.ts',
            'index.js',
          ].filter((item): item is string => typeof item === 'string');
          if (workspace.has(manifest.name)) {
            const message = 'Multiple workspace manifests declare ' + manifest.name;
            duplicateNames.set(manifest.name, message);
            diagnostics.push({ file, line: 1, column: 1, code: 'AMBIGUOUS_WORKSPACE', message });
          } else
            workspace.set(manifest.name, {
              dir: posix.dirname(path),
              targets,
              exports: manifest.exports,
            });
        }
      }
      continue;
    }
    const vue = file.endsWith('.vue');
    const svelte = file.endsWith('.svelte') && options.projectSvelte;
    if (!script.test(file) && !vue && !svelte) continue;
    if (vue && !options.projectVue) {
      diagnostics.push({
        file,
        line: 1,
        column: 1,
        code: 'VUE_DISABLED',
        message: 'Use the Vue projection to analyze SFCs.',
      });
      continue;
    }
    const adapter = vue ? options.projectVue : svelte || undefined;
    const projection = adapter?.(file, content);
    if (projection) diagnostics.push(...projection.diagnostics);
    const name = projection ? path + (projection.jsx ? '.tsx' : '.ts') : path;
    if (contents.has(name)) throw new Error('Virtual source collision: ' + file);
    const code = projection?.text ?? content;
    const doc = {
      file,
      lines: lineStarts(content),
      ...(projection ? { projection } : {}),
    };
    if (projection) {
      originalSources.set(name, path);
      virtualSources.set(path, name);
    }
    docs.set(name, doc);
    contents.set(name, code);
    names.push(name);
  }
  const fileExists = (file: string) => contents.has(posix.normalize(file));
  const readFile = (file: string) => contents.get(posix.normalize(file));
  const base = compilerOptions();
  const outputs = outputSources(root);
  const byFile = new Map<string, ts.CompilerOptions>();
  const configs = [...contents.keys()].filter((file) => config.test(file)).sort(compareText);
  const ranks = new Map<string, ReturnType<typeof configRank>>();
  const readDirectory = configDirectory(configs.length ? names : [], originalSources);
  for (const path of configs) {
    // TypeScript can omit a lower-priority .jsx beside a .tsx when choosing
    // build inputs. Keep its own resolver settings for the source inventory.
    const selected = new Set<string>();
    const host: ts.ParseConfigHost = {
      fileExists,
      readFile,
      useCaseSensitiveFileNames: true,
      readDirectory(...args) {
        const matches = readDirectory(...args);
        for (const name of matches) selected.add(name);
        return matches;
      },
    };
    const file = posix.relative(root, path);
    const parsed = ts.readConfigFile(path, readFile);
    const result = ts.parseJsonConfigFileContent(
      parsed.config ?? {},
      host,
      posix.dirname(path),
      {},
      path,
    );
    for (const error of [parsed.error, ...result.errors]) {
      if (!error || [18002, 18003].includes(error.code)) continue;
      diagnostics.push({
        file,
        line: 1,
        column: 1,
        code: 'TSCONFIG',
        message: ts.flattenDiagnosticMessageText(error.messageText, ' '),
      });
    }
    outputs.add(
      result,
      (name) => docs.has(name) && !docs.get(name)?.projection && !declaration.test(name),
    );
    const settings = { ...result.options, ...base };
    const rank = configRank(path);
    for (const input of result.fileNames) selected.add(input);
    for (const input of selected) {
      const name = virtualSources.get(input) ?? input;
      const current = ranks.get(name);
      if (current && !preferConfig(rank, current, name)) continue;
      byFile.set(name, settings);
      ranks.set(name, rank);
    }
  }
  // Every compiler read stays inside the map, including tsconfig extends and package lookup.
  const compilerHost: ts.CompilerHost = {
    fileExists,
    readFile,
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: (name) => name,
    getDefaultLibFileName: () => '/no-lib.d.ts',
    getCurrentDirectory: () => root,
    getNewLine: () => '\n',
    writeFile: () => {
      throw new Error('Analyzer emission is disabled');
    },
    getSourceFile(name, language) {
      const text = readFile(name);
      if (text === undefined) return;
      return ts.createSourceFile(name, text, language, true);
    },
  };
  const ownerOf = manifestOwners(declarations, diagnostics);
  const moduleCaches = new Map<ts.CompilerOptions, ts.ModuleResolutionCache>();
  const cache = new Map<string, ts.ResolvedModuleFull | undefined>();
  function resolve(specifier: string, file: string) {
    const key = file + '\0' + specifier;
    if (cache.has(key)) return cache.get(key);
    const settings = byFile.get(file) ?? base;
    let moduleCache = moduleCaches.get(settings);
    if (!moduleCache) {
      moduleCache = ts.createModuleResolutionCache(root, (name) => name, settings);
      moduleCaches.set(settings, moduleCache);
    }
    const lookup = (value: string) =>
      ts.resolveModuleName(value, file, settings, compilerHost, moduleCache).resolvedModule;
    const fromSource = (path: string, folder?: string) => {
      const source = outputs.source(path, folder);
      return source ? lookup(source) : undefined;
    };
    let result = lookup(specifier);
    if (!result && (specifier.startsWith('./') || specifier.startsWith('../')))
      result = fromSource(posix.join(posix.dirname(file), specifier));
    const pkg = packageOf(specifier);
    const local = pkg ? workspace.get(pkg) : undefined;
    const owner = local && pkg ? ownerOf(file, pkg) : undefined;
    if (
      !result &&
      local &&
      pkg &&
      !duplicateNames.has(pkg) &&
      !(owner && ('conflict' in owner || owner.explicit))
    ) {
      const subpath = specifier.slice(pkg.length + 1);
      function workspaceTarget(dir: string, target: string) {
        const path = posix.join(dir, target);
        if (!path.startsWith(dir + '/')) return;
        return lookup(path) ?? fromSource(path, dir);
      }
      if (local.exports !== undefined) {
        const alternatives = exportTargets(local.exports, subpath).map((target) =>
          workspaceTarget(local.dir, target),
        );
        const first = alternatives[0];
        if (first && alternatives.every((alt) => alt?.resolvedFileName === first.resolvedFileName))
          result = first;
      } else {
        for (const target of subpath ? [subpath, 'src/' + subpath] : local.targets) {
          result = workspaceTarget(local.dir, target);
          if (result) break;
        }
      }
    }
    cache.set(key, result);
    return result;
  }
  compilerHost.resolveModuleNames = (modules, file) => modules.map((name) => resolve(name, file));
  const program = ts.createProgram(names, base, compilerHost);
  const checker = program.getTypeChecker();
  const sources = program
    .getSourceFiles()
    .filter((source) => docs.has(source.fileName) && !declaration.test(source.fileName));
  for (const source of sources) {
    const doc = docs.get(source.fileName);
    if (!doc) continue;
    for (const d of program.getSyntacticDiagnostics(source)) {
      const place = point(doc, d.start ?? 0);
      if (place)
        diagnostics.push({
          file: place.file,
          line: place.line,
          column: place.column,
          code: 'TS' + d.code,
          message: ts.flattenDiagnosticMessageText(d.messageText, ' '),
        });
    }
  }
  function lookup(
    specifier: string,
    source: ts.SourceFile,
  ): { local?: ts.SourceFile; external?: string; conflict?: string } {
    const resolution = resolve(specifier, source.fileName);
    const local = resolution ? program.getSourceFile(resolution.resolvedFileName) : undefined;
    if (local) return { local };
    const pkg = packageOf(specifier);
    const configuredAlias = Object.keys(byFile.get(source.fileName)?.paths ?? {}).some(
      (p) => p !== '*' && posix.matchesGlob(specifier, p.replace('*', '**')),
    );
    if (!pkg || configuredAlias) return {};
    const owner = ownerOf(source.fileName, pkg);
    if (owner && 'conflict' in owner) return owner;
    if (owner?.explicit) return { external: owner.name };
    const conflict = duplicateNames.get(pkg);
    if (conflict) return { conflict };
    return workspace.has(pkg) ? {} : { external: owner?.name ?? pkg };
  }
  return {
    docs,
    traceLocalValues: options.traceLocalValues ?? true,
    extended: options.extendedExpressions ?? true,
    virtualModules: options.virtualModules,
    checker,
    diagnostics,
    declarations,
    program,
    lookup,
    sources,
  };
}
export type Project = ReturnType<typeof createProject>;
