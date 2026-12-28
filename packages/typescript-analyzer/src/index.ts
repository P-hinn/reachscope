import type { Inventory } from '@reachscope/shared';
import { readProject, type FileSet, type AnalyzeOptions } from './project.js';
import { inventory } from './scan.js';

export {
  lineStarts,
  location,
  type AnalyzeOptions,
  type FileSet,
  type MappedOffset,
  type Projection,
} from './project.js';

/** Analyze a static file map. Keys must be relative to a single project root. */
export function analyzeFiles(files: FileSet, options: AnalyzeOptions = {}): Inventory {
  return inventory(files, options);
}

/** Discover a local tree without emitting files or evaluating any project logic. */
export function analyzeProject(folder: string, options: AnalyzeOptions = {}): Inventory {
  options.progress?.('Reading project sources');
  const { files, diagnostics } = readProject(folder, options);
  return inventory(files, options, diagnostics);
}
