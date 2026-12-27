import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { canonicalJson, compareText, messageOf, type Diagnostic } from '@reachscope/shared';
import { projectVue } from '@reachscope/vue-analyzer';
import {
  semantic,
  readProject,
  components,
  impact,
  type Analysis,
  type FileSet,
  type AnalyzeOptions,
} from '@reachscope/typescript-analyzer/semantic';
export * from '@reachscope/typescript-analyzer/semantic';

type Adapter = NonNullable<AnalyzeOptions['projectVue']>;
const svelte: Adapter = (file, source) => {
  const diagnostics: Diagnostic[] = [];
  const spans: { start: number; end: number; original: number; script: boolean }[] = [];
  let text = '';
  function append(original: number, value: string, script: boolean) {
    text += '\n;';
    const start = text.length;
    text += value;
    spans.push({ start, end: text.length, original, script });
  }
  const markup = source
    .replace(
      /<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi,
      (whole: string, body: string, offset: number) => {
        append(offset + whole.indexOf('>') + 1, body, true);
        return ' '.repeat(whole.length);
      },
    )
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->/gi, (w) => ' '.repeat(w.length));
  if (/{[#:@/]|\blet:|<script\b|\{[^{}]*\{/i.test(markup) || spans.length > 1) {
    diagnostics.push({
      file,
      line: 1,
      column: 1,
      code: 'SVELTE_SCOPE',
      message: 'Unsupported block, directive or script scope. Template omitted.',
    });
  } else
    for (const match of markup.matchAll(/\{([^{}]+)\}/g))
      append(match.index + 1, match[1] ?? '', false);
  return {
    text,
    diagnostics,
    map(offset) {
      const span = spans.find((s) => offset >= s.start && offset < s.end);
      return span
        ? {
            offset: span.original + offset - span.start,
            method: span.script ? 'vue-script' : 'vue-template',
          }
        : undefined;
    },
  };
};
const project: Adapter = (name, source) =>
  name.endsWith('.svelte.vue') ? svelte(name, source) : projectVue(name, source);
function prepare(files: FileSet) {
  return Object.fromEntries(
    Object.entries(files).map(([name, value]) => {
      if (name.endsWith('.svelte.vue')) throw new Error('Reserved virtual Svelte path: ' + name);
      return [name.endsWith('.svelte') ? name + '.vue' : name, value];
    }),
  );
}
const original = (file: string) => file.replace(/\.svelte\.vue$/, '.svelte');
export function analyzeUsage(files: FileSet): Analysis {
  const report = semantic(prepare(files), { projectVue: project });
  const nuxt = Object.keys(files).some((f) => /(^|\/)nuxt\.config\.[cm]?[jt]s$/.test(f));
  for (const site of report.sites) {
    site.file = original(site.file);
    if (site.file.endsWith('.svelte')) site.adapter = 'svelte';
    if (site.adapter === 'vue' && (nuxt || /(^|\/)(pages|layouts)\//.test(site.file)))
      site.adapter = 'nuxt';
    if (site.specifier === '#imports' || site.specifier === '#app') {
      site.quality = 'UNKNOWN';
      site.state = 'UNKNOWN';
      site.code = 'NUXT_AUTO_IMPORT';
      site.packageName = 'UNKNOWN';
      site.reason = 'Virtual Nuxt module requires a generated mapping.';
    }
  }
  for (const d of report.diagnostics) d.file = original(d.file);
  return report;
}
export function readSources(dir: string, options: AnalyzeOptions = {}) {
  const { files, diagnostics } = readProject(dir, options);
  const extra: Record<string, string> = Object.create(null);
  function visit(sub: string) {
    for (const item of readdirSync(join(dir, sub), { withFileTypes: true })) {
      const name = posix.join(sub, item.name);
      if (
        item.isSymbolicLink() ||
        item.name.startsWith('.') ||
        [
          'node_modules',
          'dist',
          'build',
          'coverage',
          'vendor',
          'out',
          'target',
          'generated',
        ].includes(item.name) ||
        options.exclude?.some((glob) => posix.matchesGlob(name, glob))
      )
        continue;
      if (item.isDirectory()) visit(name);
      else if (item.isFile() && name.endsWith('.svelte')) {
        try {
          const path = join(dir, name);
          if (statSync(path).size > 8388608)
            throw new Error('File exceeds the 8 MiB analysis limit');
          extra[name] = readFileSync(path, 'utf8');
        } catch (error) {
          diagnostics.push({
            file: name,
            line: 1,
            column: 1,
            code: 'READ_ERROR',
            message: messageOf(error),
          });
        }
      }
    }
  }
  visit('');
  return { files: { ...files, ...extra }, diagnostics };
}
export function usageProject(dir: string, options: AnalyzeOptions = {}) {
  const { files, diagnostics } = readSources(dir, options);
  const result = analyzeUsage(files);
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
  const rows = impact(
    prepare(files),
    module.endsWith('.svelte') ? module + '.vue' : module,
    symbol,
    { projectVue: project },
  );
  return {
    diagnostics,
    rows: rows.map((r) => ({ ...r, file: original(r.file), path: r.path.map(original) })),
  };
}
export class Session {
  private cache = new Map<string, Analysis>();
  update(files: FileSet) {
    const reused: string[] = [],
      recomputed: string[] = [];
    const next = new Map<string, Analysis>();
    const report: Analysis = { schemaVersion: 2, sites: [], diagnostics: [] };
    // Replicate a single root manifest for resolution. A workspace self-reference
    // or an invalid manifest requires the full host.
    const manifest = files['package.json'];
    let split = manifest !== undefined && Object.keys(files).length > 1;
    if (split) {
      try {
        const data: unknown = JSON.parse(manifest ?? '');
        if (!data || typeof data !== 'object' || Array.isArray(data)) split = false;
        else if ('name' in data && typeof data.name === 'string') {
          const name = data.name;
          if (
            Object.entries(files).some(
              ([file, text]) => file !== 'package.json' && text.includes(name),
            )
          )
            split = false;
        }
      } catch {
        split = false;
      }
    }
    const units = components(
      split
        ? Object.fromEntries(Object.entries(files).filter(([f]) => f !== 'package.json'))
        : files,
    );
    const sharedSites = new Map<string, { site: Analysis['sites'][number]; count: number }>();
    for (const names of units) {
      const group = Object.fromEntries(names.map((name) => [name, files[name] ?? '']));
      if (split && manifest !== undefined) group['package.json'] = manifest;
      const id = canonicalJson(group);
      const cached = this.cache.get(id);
      const part = cached ?? analyzeUsage(group);
      next.set(id, part);
      (cached ? reused : recomputed).push(...names);
      for (const site of part.sites) {
        if (!split || site.file !== 'package.json') {
          report.sites.push(site);
          continue;
        }
        const key = canonicalJson(site);
        const row = sharedSites.get(key) ?? { site, count: 0 };
        row.count++;
        sharedSites.set(key, row);
      }
      report.diagnostics.push(...part.diagnostics);
    }
    for (const { site, count } of sharedSites.values())
      if (site.state !== 'NOT_OBSERVED' || count === units.length) report.sites.push(site);
    if (split) {
      if (recomputed.length) recomputed.push('package.json');
      else reused.push('package.json');
      report.diagnostics = [
        ...new Map(report.diagnostics.map((d) => [canonicalJson(d), d])).values(),
      ];
    }
    report.sites.sort((a, b) => compareText(a.file, b.file));
    report.diagnostics.sort((a, b) => compareText(a.file, b.file));
    this.cache = next;
    return { report: structuredClone(report), reused, recomputed };
  }
}
