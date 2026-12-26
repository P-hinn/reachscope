import { readdirSync, readFileSync, statSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { join, posix } from 'node:path';
import ts from 'typescript';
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
const config = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/i;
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
  exclude?: readonly string[];
  progress?: (step: string) => void;
}
export type FileSet = Readonly<Record<string, string>>;
interface Document {
  file: string;
  original: string;
  code: string;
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

export function readProject(
  folder: string,
  options: AnalyzeOptions,
): { files: FileSet; diagnostics: Diagnostic[] } {
  if (!statSync(folder).isDirectory()) throw new Error('Expected a project directory');
  const files: Record<string, string> = Object.create(null);
  const diagnostics: Diagnostic[] = [];
  function visit(path: string) {
    for (const item of readdirSync(join(folder, path), { withFileTypes: true }).sort((a, b) =>
      compareText(a.name, b.name),
    )) {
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
        (!script.test(file) && !file.endsWith('.vue') && !file.endsWith('.json')) ||
        /(?:package-lock|npm-shrinkwrap)\.json$/.test(file)
      )
        continue;
      try {
        const absolute = join(folder, file);
        if (statSync(absolute).size > 8 * 1024 * 1024)
          throw new Error('File exceeds the 8 MiB analysis limit');
        files[file] = readFileSync(absolute, 'utf8');
      } catch (error) {
        diagnostics.push({
          file,
          line: 1,
          column: 1,
          code: 'READ_ERROR',
          message: messageOf(error),
        });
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

function match(file: string, base: string, pattern: string): boolean {
  let glob = posix.resolve(base, pattern.replaceAll('\\', '/'));
  if (!/[*?]/.test(glob) && !posix.extname(glob)) glob += '/**/*';
  return posix.matchesGlob(file, glob);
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

export function createProject(files: FileSet, options: AnalyzeOptions) {
  const docs = new Map<string, Document>();
  const contents = new Map<string, string>();
  const workspace = new Map<string, { dir: string; targets: string[] }>();
  const declarations: Entry[] = [];
  const diagnostics: Diagnostic[] = [];
  const names: string[] = [];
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
          workspace.set(manifest.name, { dir: posix.dirname(path), targets });
        }
      }
      continue;
    }
    const vue = file.endsWith('.vue');
    if (!script.test(file) && !vue) continue;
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
    const projection = vue ? options.projectVue?.(file, content) : undefined;
    if (projection) diagnostics.push(...projection.diagnostics);
    const name = projection ? path + (projection.jsx ? '.tsx' : '.ts') : path;
    const code = projection?.text ?? content;
    const doc = {
      file,
      original: content,
      code,
      lines: lineStarts(content),
      ...(projection ? { projection } : {}),
    };
    docs.set(name, doc);
    contents.set(name, code);
    names.push(name);
  }
  const fileExists = (file: string) => contents.has(posix.normalize(file));
  const readFile = (file: string) => contents.get(posix.normalize(file));
  const base: ts.CompilerOptions = {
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
  const host: ts.ParseConfigHost = {
    fileExists,
    readFile,
    useCaseSensitiveFileNames: true,
    readDirectory: (dir, _extensions, exclude, include) =>
      names.filter(
        (file) =>
          (include ?? ['**/*']).some(
            (pattern) =>
              match(file, dir, pattern) ||
              match(file.replace(/\.vue\.tsx?$/, '.vue'), dir, pattern),
          ) &&
          !(exclude ?? []).some(
            (pattern) =>
              match(file, dir, pattern) ||
              match(file.replace(/\.vue\.tsx?$/, '.vue'), dir, pattern),
          ),
      ),
  };
  const byFile = new Map<string, ts.CompilerOptions>();
  // Apply broad settings first and prefer a specialized consumer over its base.
  const priority = (path: string) =>
    path.endsWith('.base.json') ? 0 : path.endsWith('/tsconfig.json') ? 1 : 2;
  const configs = [...contents.keys()]
    .filter((file) => config.test(file))
    .sort(
      (a, b) =>
        posix.dirname(a).length - posix.dirname(b).length ||
        priority(a) - priority(b) ||
        compareText(a, b),
    );
  for (const path of configs) {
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
    const settings = { ...result.options, ...base };
    for (const name of result.fileNames) byFile.set(name, settings);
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
  const cache = new Map<string, ts.ResolvedModuleFull | undefined>();
  function resolve(specifier: string, file: string) {
    const key = file + '\0' + specifier;
    if (cache.has(key)) return cache.get(key);
    const settings = byFile.get(file) ?? base;
    const lookup = (value: string) =>
      ts.resolveModuleName(value, file, settings, compilerHost).resolvedModule;
    let result = lookup(specifier);
    const pkg = packageOf(specifier);
    const local = pkg ? workspace.get(pkg) : undefined;
    if (!result && local && pkg) {
      const subpath = specifier.slice(pkg.length + 1);
      for (const target of subpath ? [subpath, 'src/' + subpath] : local.targets) {
        result = lookup(posix.join(local.dir, target));
        if (result) break;
      }
    }
    cache.set(key, result);
    return result;
  }
  compilerHost.resolveModuleNames = (modules, file) => modules.map((name) => resolve(name, file));
  const program = ts.createProgram(names, base, compilerHost);
  const checker = program.getTypeChecker();
  function lookup(specifier: string, source: ts.SourceFile) {
    const resolution = resolve(specifier, source.fileName);
    const local = resolution ? program.getSourceFile(resolution.resolvedFileName) : undefined;
    if (local) return { local };
    const pkg = packageOf(specifier);
    const configuredAlias = Object.keys(byFile.get(source.fileName)?.paths ?? {}).some(
      (p) => p !== '*' && posix.matchesGlob(specifier, p.replace('*', '**')),
    );
    if (!pkg || configuredAlias || workspace.has(pkg)) return {};
    const owner = declarations
      .filter(
        (d) =>
          d.specifier === pkg &&
          (posix.dirname(d.file) === '.' ||
            source.fileName.startsWith(root + '/' + posix.dirname(d.file) + '/')),
      )
      .sort((a, b) => b.file.length - a.file.length)[0];
    return { external: owner?.packageName ?? pkg };
  }
  return {
    docs,
    traceLocalValues: options.traceLocalValues ?? true,
    extended: options.extendedExpressions ?? true,
    checker,
    diagnostics,
    declarations,
    program,
    lookup,
    sources: program
      .getSourceFiles()
      .filter((source) => docs.has(source.fileName) && !declaration.test(source.fileName)),
  };
}
export type Project = ReturnType<typeof createProject>;
