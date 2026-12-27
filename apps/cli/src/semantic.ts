import { lstatSync, readFileSync } from 'node:fs';
import type { Command } from 'commander';
import {
  compareApi,
  impactProject,
  review,
  usageProject,
  type Site,
} from '@reachscope/core/semantic';
import { validation, summarize } from '@reachscope/benchmark';
import { clean, semanticHtml } from '@reachscope/reporter';
import { staticCaveat, type Diagnostic } from '@reachscope/shared';
import type { Settings } from './settings.js';
function show(
  cfg: Settings,
  title: string,
  data: object,
  columns: string[],
  rows: string[][],
  diagnostics: Diagnostic[] = [],
  notes: string[] = [],
) {
  const details = [...notes, ...diagnostics.map((d) => place(d) + ' ' + d.code + ' ' + d.message)];
  if (!rows.length) details.push('No matching observations in scope.');
  if (cfg.format === 'json')
    cfg.emit({ schemaVersion: 2, title, caveat: staticCaveat, ...data, diagnostics });
  else if (cfg.format === 'html') cfg.output(semanticHtml(title, columns, rows, details));
  else
    cfg.output(
      [title, ...details, columns.join('  '), ...rows.map((row) => row.join('  ')), staticCaveat]
        .map(clean)
        .join('\n') + '\n',
    );
}
function place(s: Pick<Site, 'file' | 'line' | 'column'>) {
  return s.file + ':' + s.line + ':' + s.column;
}
function describe(value: ReturnType<typeof compareApi>[number]['before']) {
  if (!value) return '∅';
  return value
    .map((def) => {
      if ('shape' in def) return def.shape;
      const generics = def.generics.length ? '<' + def.generics.join(', ') + '>' : '';
      const parameters = def.parameters
        .map((p) => (p.rest ? '...' : '') + p.type + (p.optional ? '?' : ''))
        .join(', ');
      return generics + '(' + parameters + ') → ' + def.returns;
    })
    .join(' | ')
    .replace(/\s+/g, ' ');
}
function declaration(path: string) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 8388608 || !/\.d\.[cm]?ts$/i.test(path))
    throw new Error('Expected a local .d.ts, .d.mts or .d.cts file up to 8 MiB');
  return readFileSync(path, 'utf8');
}
export function attach(cli: Command, config: () => Settings) {
  const check = (d: Diagnostic[]) => {
    if (cli.opts().failOnDiagnostics && d.length) process.exitCode = 2;
  };
  cli
    .command('usage <package> [directory]')
    .description('Trace API uses and uncertain origins')
    .action((pkg: string, dir = '.') => {
      const cfg = config();
      const r = usageProject(dir, cfg);
      const sites = r.sites.filter((s) => s.packageName === pkg);
      const unresolved = r.sites.filter((s) => s.packageName === 'UNKNOWN');
      show(
        cfg,
        'API usage · ' + pkg,
        { packageName: pkg, sites, unresolved },
        ['Location', 'Adapter', 'Package', 'Symbol', 'Evidence', 'Quality', 'Reason'],
        [...sites, ...unresolved].map((s) => [
          place(s),
          s.adapter,
          s.packageName,
          s.symbol,
          s.state,
          s.quality,
          s.code,
        ]),
        r.diagnostics,
        ['Unattributed observations are separate from package matches.'],
      );
      check(r.diagnostics);
    });
  cli
    .command('impact <module> [directory]')
    .description('Find direct and transitive consumers of a project-relative module')
    .option('--symbol <name>', 'filter the first hop by export')
    .action((mod: string, dir = '.', opts: { symbol?: string }) => {
      const cfg = config();
      const r = impactProject(dir, mod, opts.symbol, cfg);
      show(
        cfg,
        'Refactoring impact · ' + mod,
        { module: mod, symbol: opts.symbol, consumers: r.rows },
        ['Import', 'Quality', 'Reason', 'Path'],
        r.rows.map((row) => [place(row), row.quality, row.code, row.path.join(' → ')]),
        r.diagnostics,
      );
      check(r.diagnostics);
    });
  for (const name of ['breaking-changes', 'migration']) {
    const cmd = cli
      .command(name + ' [directory]')
      .description('Compare two local declaration surfaces and review consumers')
      .requiredOption('--before <file>', 'previous declaration')
      .requiredOption('--after <file>', 'new declaration');
    if (name === 'migration') cmd.requiredOption('--package <name>', 'package to migrate');
    else cmd.option('--package <name>', 'include matching project sites');
    cmd.action((dir = '.', opts: { package?: string; before: string; after: string }) => {
      const cfg = config();
      const changes = compareApi(declaration(opts.before), declaration(opts.after));
      const analysis = opts.package ? usageProject(dir, cfg) : undefined;
      const mapped = analysis && opts.package ? review(opts.package, changes, analysis) : [];
      const diagnostics = analysis?.diagnostics ?? [];
      const tasks = mapped.filter(
        (x) => x.action !== 'INFORMATION' && x.quality !== 'NOT_OBSERVED',
      );
      show(
        cfg,
        name === 'migration' ? 'Migration review' : 'Potential breaking changes',
        {
          packageName: opts.package,
          changes,
          review: mapped,
          ...(name === 'migration' ? { tasks } : {}),
        },
        ['Export', 'Change', 'Before → after', 'Evidence', 'Review', 'Locations'],
        changes.map((c, i) => {
          const row = mapped[i];
          return [
            c.symbol,
            c.code,
            describe(c.before) + '  ⇒  ' + describe(c.after),
            row?.quality ?? 'UNASSESSED',
            row?.action ?? '',
            row?.sites.map(place).join(', ') ?? '',
          ];
        }),
        diagnostics,
        [
          'Structural differences require a compatibility review. Site evidence describes usage only.',
          ...(name === 'migration' ? [tasks.length + ' change rows require inspection.'] : []),
        ],
      );
      check(diagnostics);
    });
  }
}
export function runValidation(cfg: Settings, mode: Parameters<typeof validation>[0]) {
  const report = validation(mode);
  const split = Map.groupBy(report.rows, (row) => row.id.split('-')[0] ?? '');
  const partitions = Object.fromEntries(
    [...split].map(([group, rows]) => [
      group,
      summarize(
        rows.map((r) => ({ expected: r.expected, actual: r.outcomes.crossFramework.actual })),
      ),
    ]),
  );
  const percent = (n: number | null) => (n === null ? 'n/a' : (100 * n).toFixed(2) + '%');
  show(
    cfg,
    'Semantic benchmark · ' + mode,
    { ...report, partitions },
    ['Method', 'Precision', 'Recall', 'F1', 'Unknown recognition', 'FP', 'FN'],
    Object.entries(report.metrics).map(([name, m]) => [
      name,
      percent(m.precision),
      percent(m.recall),
      percent(m.f1),
      percent(m.unknownRecognition),
      String(m.fp),
      String(m.fn),
    ]),
    [],
    [
      report.equal +
        '/' +
        report.count +
        ' incremental reports identical · ' +
        report.partial +
        ' with reuse',
      ...Object.entries(partitions).map(
        ([name, m]) =>
          'D · ' +
          name +
          ' · ' +
          m.tp +
          '/' +
          (m.tp + m.fn) +
          ' calls · ' +
          m.recognizedUnknown +
          '/' +
          m.unresolvable +
          ' unresolved',
      ),
      ...(mode === 'validation'
        ? ['The generated families were inspected during development. Read transfer separately.']
        : []),
      'Corpus SHA-256 ' + report.sha256,
    ],
  );
  if (report.equal !== report.count) process.exitCode = 2;
}
