import { compareText } from '@reachscope/shared';
import { projectSvelte } from './svelte.js';
import { projectVue } from '@reachscope/vue-analyzer';
import {
  semantic,
  readProject,
  components,
  finalizeSites,
  analyzeImpact,
  type Analysis,
  type FileSet,
  type AnalyzeOptions,
} from '@reachscope/typescript-analyzer/semantic';
export * from '@reachscope/typescript-analyzer/semantic';

const adapters = { projectVue, projectSvelte, virtualModules: ['#app', '#imports'] };
function adapterOptions(options: Pick<AnalyzeOptions, 'progress'>) {
  return options.progress ? { ...adapters, progress: options.progress } : adapters;
}
export function analyzeUsage(
  files: FileSet,
  options: Pick<AnalyzeOptions, 'progress'> = {},
): Analysis {
  const report = semantic(files, adapterOptions(options));
  const nuxt = Object.keys(files).some((f) => /(^|\/)nuxt\.config\.[cm]?[jt]s$/.test(f));
  for (const site of report.sites) {
    if (site.adapter === 'vue' && (nuxt || /(^|\/)(pages|layouts)\//.test(site.file)))
      site.adapter = 'nuxt';
    if (site.specifier && adapters.virtualModules.includes(site.specifier)) {
      site.adapter = 'nuxt';
      site.quality = 'UNKNOWN';
      site.state = 'UNKNOWN';
      site.code = 'NUXT_AUTO_IMPORT';
      site.packageName = 'UNKNOWN';
      site.reason = 'Virtual Nuxt module requires a generated mapping.';
    }
  }
  return report;
}
export function readSources(dir: string, options: AnalyzeOptions = {}) {
  options.progress?.('Reading project sources');
  return readProject(dir, { ...options, projectSvelte });
}
export function usageProject(dir: string, options: AnalyzeOptions = {}) {
  const { files, diagnostics } = readSources(dir, options);
  const result = analyzeUsage(files, options);
  result.diagnostics.push(...diagnostics);
  return result;
}
export function impactProject(
  dir: string,
  module: string,
  symbol?: string,
  options: AnalyzeOptions = {},
) {
  const { files, diagnostics } = readSources(dir, options);
  const result = analyzeImpact(files, module, symbol, adapterOptions(options));
  return { diagnostics: [...diagnostics, ...result.diagnostics], rows: result.rows };
}
interface CachedGroup {
  names: string[];
  texts: string[];
  report: Analysis;
}

const emptyReport = (): Analysis => ({ schemaVersion: 2, sites: [], diagnostics: [] });

function shareManifest(files: FileSet) {
  if (!Object.hasOwn(files, 'package.json')) return;
  const raw = files['package.json'];
  if (raw === undefined || Object.keys(files).length < 3) return;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    if ('name' in data && typeof data.name === 'string') {
      const name = data.name;
      // Self references can couple disconnected groups. An escaped specifier
      // need not contain the package name as a literal substring.
      if (
        Object.entries(files).some(
          ([file, text]) => file !== 'package.json' && (text.includes(name) || text.includes('\\')),
        )
      )
        return;
    }
    return raw;
  } catch {
    return;
  }
}

/** Cache connected input groups, batching all invalidated groups into one compiler program. */
export class Session {
  private cache = new Map<string, CachedGroup>();
  private manifest: string | undefined;
  private shared = emptyReport();
  private previous = emptyReport();

  // Fast path for repeated snapshots. Group membership is already known when
  // all own paths and their texts match, even if the input object was mutated.
  private unchanged(files: FileSet) {
    const names: string[] = [];
    for (const group of this.cache.values()) {
      for (let i = 0; i < group.names.length; i++) {
        const name = group.names[i];
        if (!name || !Object.hasOwn(files, name) || group.texts[i] !== files[name]) return;
        names.push(name);
      }
    }
    if (this.manifest !== undefined) {
      if (!Object.hasOwn(files, 'package.json') || files['package.json'] !== this.manifest) return;
      names.push('package.json');
    }
    return names.length === Object.keys(files).length ? names : undefined;
  }

  update(files: FileSet) {
    const all = this.unchanged(files);
    if (all)
      return { report: structuredClone(this.previous), reused: all, recomputed: [] as string[] };
    const reused: string[] = [],
      recomputed: string[] = [];
    const next = new Map<string, CachedGroup>();
    const pending: Record<string, string> = Object.create(null);
    const owners = new Map<string, Analysis>();
    const manifest = shareManifest(files);
    const units = components(
      manifest === undefined
        ? files
        : Object.fromEntries(Object.entries(files).filter(([f]) => f !== 'package.json')),
      manifest,
    );
    for (const names of units) {
      const id = names[0];
      if (!id) throw new Error('Expected a non-empty source path');
      const prior = this.cache.get(id);
      // Exact snapshots also detect in-place edits on the caller's file map.
      if (
        prior &&
        this.manifest === manifest &&
        prior.names.length === names.length &&
        names.every((name, i) => name === prior.names[i] && files[name] === prior.texts[i])
      ) {
        next.set(id, prior);
        for (const name of names) reused.push(name);
        continue;
      }
      const part = emptyReport();
      const texts = names.map((name) => {
        recomputed.push(name);
        owners.set(name, part);
        const text = files[name] ?? '';
        pending[name] = text;
        return text;
      });
      next.set(id, { names, texts, report: part });
    }

    let shared = manifest === undefined ? emptyReport() : this.shared;
    if (recomputed.length) {
      if (manifest !== undefined) pending['package.json'] = manifest;
      const batch = analyzeUsage(pending);
      shared = emptyReport();
      const owner = (file: string) => {
        if (manifest !== undefined && file === 'package.json') return shared;
        // A single conservative group can contain noncanonical input paths.
        const first = recomputed[0];
        const part = owners.get(units.length === 1 && first ? first : file);
        if (!part) throw new Error('Unexpected source in incremental report: ' + file);
        return part;
      };
      for (const site of batch.sites) owner(site.file).sites.push(site);
      for (const d of batch.diagnostics) owner(d.file).diagnostics.push(d);
    }
    if (manifest !== undefined) (recomputed.length ? recomputed : reused).push('package.json');

    const report = emptyReport();
    for (const { report: part } of next.values()) {
      for (const site of part.sites) report.sites.push(site);
      for (const d of part.diagnostics) report.diagnostics.push(d);
    }
    if (manifest !== undefined) {
      for (const site of shared.sites) report.sites.push(site);
      for (const d of shared.diagnostics) report.diagnostics.push(d);
      report.sites = finalizeSites(report.sites);
    } else report.sites.sort((a, b) => compareText(a.file, b.file));
    report.diagnostics.sort((a, b) => compareText(a.file, b.file));
    this.cache = next;
    this.manifest = manifest;
    this.shared = shared;
    this.previous = report;
    return { report: structuredClone(report), reused, recomputed };
  }
}
