import { attach, runValidation } from './semantic.js';
import { existsSync } from 'node:fs';
import { Command, Option, CommanderError } from 'commander';
import { withEngine, type Engines } from './actions.js';
import { AdvisoryDatabase, databaseVersion } from '@reachscope/database';
import { clean, renderTerminal, renderHtml, renderBenchmark } from '@reachscope/reporter';
import { messageOf, z } from '@reachscope/shared';
import { initialize, settings, type Flags } from './settings.js';
import { localRecords, openRead, update } from './data.js';

function writeDiagnostic(text: string) {
  process.stderr.write(text.split('\n').map(clean).join('\n'));
}

export function buildProgram(engines?: Engines) {
  const cli = new Command()
    .configureOutput({ writeErr: writeDiagnostic })
    .name('reachscope')
    .version('0.1.0')
    .description('Trace library usage, review API changes and inspect optional advisory evidence')
    .option('--config <file>', 'read JSON configuration from this file')
    .option('--database <file>', 'use a specific SQLite file')
    .option('--offline', 'deny network access')
    .option('--debug', 'print diagnostics and progress to stderr')
    .option('--no-progress', 'disable interactive progress')
    .option('--no-color', 'disable ANSI color')
    .option('-o, --output <file>', 'write a new output file exclusively')
    .option('--fail-on-diagnostics', 'return status 2 when source diagnostics exist')
    .addOption(
      new Option('-f, --format <format>', 'output format').choices(['terminal', 'json', 'html']),
    )
    .hook('preAction', (_, command) => {
      // An unset shell variable must not select a default database, import
      // the sample, remove a filter or redirect a report to stdout.
      for (const [option, value] of Object.entries(command.optsWithGlobals()))
        if (value === '') throw new Error('--' + option + ' cannot be empty');
      if (command.processedArgs.includes(''))
        throw new Error('Empty argument for ' + command.name() + '. Supply a value or omit it.');
    })
    .showHelpAfterError()
    .exitOverride();
  const flags = () => cli.opts<Flags>();
  const config = () => settings(flags());

  const benchmark = withEngine(engines?.benchmark, () => import('@reachscope/benchmark'));
  const inventory = withEngine(engines?.core, () => import('@reachscope/core'));
  attach(cli, config, engines?.semantic);
  cli
    .command('benchmark')
    .description('Evaluate the bundled synthetic corpus without running its code')
    .option('--baseline', 'replay the first semantic trial for the selected suite')
    .option('--challenge', 'run the separate stress cases')
    .option('--framework', 'compare framework projections')
    .option('--validation', 'run validation families and transfer controls')
    .option('--incremental', 'compare edited and clean reports')
    .action(
      benchmark(
        (
          engine,
          options: {
            baseline?: boolean;
            challenge?: boolean;
            validation?: boolean;
            framework?: boolean;
            incremental?: boolean;
          },
        ) => {
          const modes = (['validation', 'framework', 'incremental'] as const).filter(
            (k) => options[k],
          );
          if (modes.length > 1 || (modes.length && (options.baseline || options.challenge)))
            throw new Error('Choose a single v2 benchmark mode');
          if (modes[0]) return runValidation(config(), modes[0], engine);
          const { runBenchmark, methods, loadCases } = engine;
          const cfg = config();
          const suite = options.challenge ? 'challenge' : 'main';
          const result = runBenchmark(loadCases(suite), cfg.progress, options.baseline, suite);
          if (cfg.format === 'html') {
            cfg.output(renderBenchmark(result));
            return;
          }
          if (cfg.format === 'json') {
            cfg.emit(result);
            return;
          }
          const percent = (n: number | null) => (n === null ? 'n/a' : (n * 100).toFixed(2) + '%');
          const lines = [
            'ReachScope  /  Synthetic benchmark ' + result.corpusVersion,
            result.cases.length +
              ' fixtures · ' +
              result.metrics.semantic.resolvable +
              ' statically resolvable',
            'Method       Precision    Recall       F1           FP     FN     Unknown',
          ];
          for (const name of methods) {
            const m = result.metrics[name];
            lines.push(
              [
                name.padEnd(13),
                percent(m.precision).padEnd(13),
                percent(m.recall).padEnd(13),
                percent(m.f1).padEnd(13),
                String(m.fp).padEnd(7),
                String(m.fn).padEnd(7),
                percent(m.unknownRate),
              ].join(''),
            );
          }
          lines.push('Synthetic results only. See --format json for individual cases and caveats.');
          cfg.output(lines.join('\n') + '\n');
        },
      ),
    );

  cli
    .command('init')
    .description('Create an offline JSON configuration without overwriting files')
    .action(() => {
      const path = flags().config ?? 'reachscope.config.json';
      initialize(path);
      process.stdout.write('Created ' + clean(path) + '\n');
    });
  cli
    .command('doctor')
    .description('Check the runtime and available database')
    .action(() => {
      const cfg = config();
      using db = openRead(cfg);
      const stats = db.validate();
      cfg.emit({
        node: process.version,
        platform: process.platform,
        databaseVersion,
        offline: cfg.offline,
        database: existsSync(cfg.database) ? cfg.database : 'BUNDLED_SAMPLE',
        records: stats.records,
        network:
          'Only db update --osv ID and db build --osv ID can contact OSV. Offline mode blocks both.',
      });
    });

  const data = cli.command('db').description('Manage the local advisory database');
  for (const name of ['update', 'build'] as const) {
    data
      .command(name + ' [input]')
      .description(
        name === 'update'
          ? 'Import a JSON file, directory, OSV ID or the bundled sample'
          : 'Build a deterministic database at a new path',
      )
      .option('--osv <id>', 'explicitly fetch one public OSV record')
      .option('--license <name>', 'supply a verified data license for raw OSV input')
      .option('--attribution <text>', 'supply credit and license URL for raw OSV input')
      .option('--source <uri>', 'source label for local OSV input')
      .action(async (input: string | undefined, options: Parameters<typeof update>[2]) => {
        await update(config(), input, options, name === 'build');
      });
  }
  data
    .command('validate [input]')
    .description('Check a local JSON file, directory or the selected database')
    .action((input?: string) => {
      const cfg = config();
      using db = input ? new AdvisoryDatabase() : openRead(cfg);
      if (input) db.import(localRecords(input));
      cfg.emit({ valid: true, ...db.validate() });
    });
  data
    .command('stats')
    .description('Show database quality and coverage')
    .action(() => {
      const cfg = config();
      using db = openRead(cfg);
      cfg.emit(db.stats());
    });
  data
    .command('export')
    .description('Export complete history as deterministic JSON')
    .action(() => {
      const cfg = config();
      using db = openRead(cfg);
      cfg.output(db.export());
    });
  data
    .command('history [id]')
    .description('List normalized revisions as JSON')
    .action((id?: string) => {
      const cfg = config();
      using db = openRead(cfg);
      cfg.output(JSON.stringify(db.history(id), null, 2) + '\n');
    });

  for (const name of ['inventory', 'advisories'] as const) {
    cli
      .command(name + ' [directory]')
      .description(
        name === 'inventory'
          ? 'Collect static library evidence'
          : 'Show all matching records and their evidence',
      )
      .action(
        inventory(({ analyzeProject, assess }, directory: string = '.') => {
          const cfg = config();
          const inventory = analyzeProject(directory, {
            exclude: cfg.exclude,
            progress: cfg.progress,
          });
          const result =
            name === 'inventory'
              ? inventory
              : (() => {
                  using db = openRead(cfg);
                  const snapshot = db.packageSnapshot(
                    inventory.entries.map((item) => item.packageName),
                  );
                  return assess(
                    inventory,
                    snapshot.records,
                    existsSync(cfg.database) ? 'LOCAL_DATABASE' : 'BUNDLED_SAMPLE',
                    snapshot.total,
                  );
                })();
          cfg.output(
            cfg.format === 'json'
              ? JSON.stringify(result, null, 2) + '\n'
              : cfg.format === 'html'
                ? renderHtml(result)
                : renderTerminal(result, cfg.color),
          );
          if (flags().failOnDiagnostics && inventory.diagnostics.length) process.exitCode = 2;
        }),
      );
  }
  return cli;
}

export async function run(argv = process.argv) {
  const command = buildProgram();
  try {
    await command.parseAsync(argv);
  } catch (error) {
    if (error instanceof CommanderError) {
      process.exitCode = error.exitCode;
      return;
    }
    const message =
      error instanceof z.ZodError
        ? error.issues
            .slice(0, 5)
            .map((issue) => issue.path.join('.') + ' ' + issue.message)
            .join(' · ')
        : messageOf(error);
    process.stderr.write('reachscope: ' + clean(message) + '\n');
    if (argv.includes('--debug') && error instanceof Error)
      writeDiagnostic((error.stack ?? message) + '\n');
    process.exitCode = 1;
  }
}
