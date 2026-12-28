import ts from 'typescript';
import { posix } from 'node:path';
import { moduleTarget, type FileSet } from '../project.js';

/** Group possible resolution edges. Unknown project-wide effects require a full pass. */
export function components(files: FileSet, rootManifest?: string): string[][] {
  const names = Object.keys(files).sort();
  const groups = new Map<string, Set<string>>();
  for (const file of names) {
    if (
      /\.json$|\.d\.[cm]?ts$|\.vue$|\.svelte$/i.test(file) ||
      /\b(?:declare|require)\b|\bimport\s*[(/]/.test(files[file] ?? '') ||
      /(?:^|\/)node_modules\//.test(file) ||
      file.includes('\\') ||
      posix.normalize(file) !== file
    )
      return [names];
    groups.set(file, new Set());
  }
  // The shared manifest is not a group member, but its directory entry and
  // private import mappings can decide which two source files are connected.
  const resolve = moduleTarget(files, rootManifest);
  for (const file of names) {
    for (const item of ts.preProcessFile(files[file] ?? '', true, true).importedFiles) {
      if (!/^[.#/\\]/.test(item.fileName)) continue;
      const name = resolve(file, item.fileName);
      if (!name) continue;
      groups.get(name)?.add(file);
      groups.get(file)?.add(name);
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
