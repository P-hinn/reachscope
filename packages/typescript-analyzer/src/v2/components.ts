import ts from 'typescript';
import { posix } from 'node:path';
import type { FileSet } from '../project.js';
/** Group files by potential resolution edges. Ambiguous project settings invalidate the whole tree. */
export function components(files: FileSet): string[][] {
  const names = Object.keys(files).sort();
  const groups = new Map(names.map((name) => [name, new Set<string>()]));
  for (const file of names) {
    const code = files[file] ?? '';
    if (
      /\.json$|\.d\.[cm]?ts$|\.vue$|\.svelte$/i.test(file) ||
      /\b(?:declare|require|import\s*\()/.test(code) ||
      file.includes('\\')
    )
      return [names];
    for (const item of ts.preProcessFile(code, true, true).importedFiles) {
      if (!item.fileName.startsWith('.')) continue;
      const target = posix
        .normalize(posix.join(posix.dirname(file), item.fileName))
        .replace(/\.[cm]?jsx?$/, '');
      for (const name of names) {
        const candidate = name.replace(/\.[cm]?[jt]sx?$/, '');
        if (candidate === target || candidate === target + '/index' || name === target) {
          groups.get(name)?.add(file);
          groups.get(file)?.add(name);
        }
      }
    }
  }
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const file of names) {
    if (seen.has(file)) continue;
    const cluster = new Set([file]);
    for (const name of cluster) {
      seen.add(name);
      for (const other of groups.get(name) ?? []) cluster.add(other);
    }
    result.push([...cluster].sort());
  }
  return result;
}
