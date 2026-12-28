import { posix } from 'node:path';
import type ts from 'typescript';
import { compareText } from '@reachscope/shared';

function glob(base: string, value: string) {
  const pattern = posix.resolve(base, value.replaceAll('\\', '/'));
  return !/[*?]/.test(pattern) && !posix.extname(pattern) ? pattern + '/**/*' : pattern;
}

/** Limit local include patterns to a sorted directory slice. Inherited
 * patterns and explicit sibling paths can still select other directories. */
export function configDirectory(
  files: readonly string[],
  originals: ReadonlyMap<string, string>,
): ts.ParseConfigHost['readDirectory'] {
  const names = [...files].sort(compareText);
  function lowerBound(prefix: string) {
    let lo = 0,
      hi = names.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((names[mid] ?? '') < prefix) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return (dir, _extensions, exclude, include) => {
    const allow = (include ?? ['**/*']).map((item) => glob(dir, item));
    const deny = (exclude ?? []).map((item) => glob(dir, item));
    const prefix = posix.normalize(dir).replace(/\/$/, '') + '/';
    const local = allow.every((pattern) => pattern.startsWith(prefix));
    const result: string[] = [];
    for (let i = local ? lowerBound(prefix) : 0; i < names.length; i++) {
      const file = names[i];
      if (!file || (local && !file.startsWith(prefix))) break;
      const original = originals.get(file);
      const matches = (pattern: string) =>
        posix.matchesGlob(file, pattern) ||
        (original !== undefined && posix.matchesGlob(original, pattern));
      if (allow.some(matches) && !deny.some(matches)) result.push(file);
    }
    return result;
  };
}

export function configRank(path: string) {
  const file = posix.basename(path).toLowerCase();
  return {
    path,
    depth: posix.dirname(path).split('/').length,
    base: file.endsWith('.base.json'),
    specialized: !/^[jt]sconfig\.json$/.test(file),
    js: file.startsWith('jsconfig'),
  };
}
type Rank = ReturnType<typeof configRank>;

/** Compiler settings are selected per consumer, independent of discovery order. */
export function preferConfig(candidate: Rank, current: Rank, source: string) {
  if (candidate.depth !== current.depth) return candidate.depth > current.depth;
  if (candidate.base !== current.base) return !candidate.base;
  if (candidate.js !== current.js) return candidate.js === /\.[cm]?jsx?$/i.test(source);
  if (candidate.specialized !== current.specialized) return candidate.specialized;
  return compareText(candidate.path, current.path) > 0;
}
