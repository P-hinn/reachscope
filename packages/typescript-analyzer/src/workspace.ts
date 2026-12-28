import { posix } from 'node:path';
import ts from 'typescript';

function inside(folder: string, file: string) {
  const suffix = posix.relative(folder, file);
  return !!suffix && suffix !== '..' && !suffix.startsWith('../') && !posix.isAbsolute(suffix);
}

/** Reverse only compiler-declared output paths to unique, included source files.
 * This index never reads the output directory or emits the program. */
export function outputSources(projectRoot: string) {
  const sources = new Map<string, string | null>();
  function add(config: ts.ParsedCommandLine, eligible: (path: string) => boolean) {
    const { rootDir, outDir, declarationDir, outFile, noEmit } = config.options;
    if (!rootDir || !(outDir || declarationDir) || outFile || noEmit) return;
    for (const file of config.fileNames) {
      if (!eligible(file) || !inside(rootDir, file)) continue;
      // The explicit root makes output names independent of other files.
      const unit = { ...config, fileNames: [file] };
      for (const path of ts.getOutputFileNames(unit, file, false)) {
        if (path.endsWith('.map') || !inside(projectRoot, path) || path === file) continue;
        sources.set(path, sources.has(path) && sources.get(path) !== file ? null : file);
      }
    }
  }
  function source(path: string, folder?: string) {
    const name = sources.get(path);
    return name && (!folder || inside(folder, name)) ? name : undefined;
  }
  return { add, source };
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function safePath(value: string) {
  return (
    !/[\\%?#]/.test(value) &&
    value
      .split('/')
      .every(
        (part) => part && part !== '.' && part !== '..' && part.toLowerCase() !== 'node_modules',
      )
  );
}

/** Match a package subpath exactly or with a single capture. Never fall back to
 * a conventional entry after an explicit export blocked the requested path. */
export function exportTargets(entries: unknown, subpath: string): string[] {
  if (subpath && !safePath(subpath)) return [];
  let value = entries;
  let capture: string | undefined;
  if (object(entries) && Object.keys(entries).some((k) => k.startsWith('.'))) {
    const requested = subpath ? './' + subpath : '.';
    if (Object.hasOwn(entries, requested)) value = entries[requested];
    else {
      let best = -1,
        length = 0;
      value = undefined;
      for (const pattern of Object.keys(entries)) {
        const i = pattern.indexOf('*');
        if (
          !pattern.startsWith('./') ||
          i < 0 ||
          pattern.lastIndexOf('*') !== i ||
          i < best ||
          (i === best && pattern.length <= length)
        )
          continue;
        const prefix = pattern.slice(0, i),
          suffix = pattern.slice(i + 1);
        if (
          !requested.startsWith(prefix) ||
          !requested.endsWith(suffix) ||
          requested.length <= prefix.length + suffix.length
        )
          continue;
        best = i;
        length = pattern.length;
        capture = requested.slice(i, requested.length - suffix.length);
        value = entries[pattern];
      }
    }
  } else if (subpath) return [];

  // No target runtime is known. Every conditional branch must identify the
  // same source after TypeScript substitutions, including the types branch.
  const queue = [value];
  const targets = new Set<string>();
  for (const item of queue) {
    if (typeof item === 'string') {
      if (!item.startsWith('./') || (item.includes('*') && !capture)) return [];
      const target = item.slice(2).replaceAll('*', () => capture ?? '');
      if (!safePath(target)) return [];
      targets.add(target);
    } else if (object(item)) {
      const keys = Object.keys(item);
      if (!keys.length || keys.some((k) => k.startsWith('.')) || queue.length + keys.length > 64)
        return [];
      for (const key of keys) queue.push(item[key]);
    } else return [];
  }
  return [...targets];
}
