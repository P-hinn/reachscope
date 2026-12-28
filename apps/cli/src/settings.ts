import {
  type BigIntStats,
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { z } from '@reachscope/shared';
import { clean, renderSummary } from '@reachscope/reporter';

const configSchema = z.strictObject({
  schemaVersion: z.literal(1),
  database: z.string().min(1).optional(),
  offline: z.boolean().default(false),
  exclude: z.array(z.string().min(1)).default([]),
  format: z.enum(['terminal', 'json', 'html']).default('terminal'),
});
export interface Flags {
  config?: string;
  database?: string;
  offline?: boolean;
  debug?: boolean;
  format?: string;
  output?: string;
  color?: boolean;
  progress?: boolean;
  failOnDiagnostics?: boolean;
}
export function readJson(path: string): unknown {
  try {
    if (!lstatSync(path).isFile()) throw new Error('Expected a regular JSON file');
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error('Cannot read JSON from ' + path, { cause: error });
  }
}
export function settings(flags: Flags) {
  const path = resolve(flags.config ?? 'reachscope.config.json');
  const config = configSchema.parse(
    flags.config || existsSync(path) ? readJson(path) : { schemaVersion: 1 },
  );
  const format = z.enum(['terminal', 'json', 'html']).parse(flags.format ?? config.format);
  const database = flags.database
    ? resolve(flags.database)
    : config.database
      ? resolve(dirname(path), config.database)
      : join(homedir(), '.reachscope', 'advisories.sqlite');
  const offline = Boolean(flags.offline || config.offline);
  const color = Boolean(
    flags.color !== false && !process.env.NO_COLOR && process.stdout.isTTY && !flags.output,
  );
  const progress = (step: string) => {
    if (flags.debug || (flags.progress !== false && process.stderr.isTTY && format === 'terminal'))
      process.stderr.write(clean((flags.debug ? '[debug] ' : '› ') + step) + '\n');
  };
  const output = (text: string) => writeReport(flags.output, database, () => text);
  const render = (data: unknown): string => {
    if (format === 'html' && data && typeof data === 'object' && !Array.isArray(data))
      return renderSummary({ ...data });
    if (format === 'json' || !data || typeof data !== 'object' || Array.isArray(data))
      return JSON.stringify(data, null, 2) + '\n';
    return (
      Object.entries(data)
        .map(([name, value]) => clean(name.padEnd(24) + String(value)))
        .join('\n') + '\n'
    );
  };
  const emit = (data: unknown) => output(render(data));
  // Reserve the destination before a database write. A late EEXIST would
  // otherwise leave a successful import behind an unsuccessful CLI exit.
  const emitUpdate = (operation: () => object) =>
    writeReport(flags.output, database, () => render(operation()));
  return {
    format,
    database,
    explicit: Boolean(config.database || flags.database),
    exclude: config.exclude,
    offline,
    color,
    progress,
    output,
    emit,
    emitUpdate,
  };
}
function writeReport(dest: string | undefined, database: string, produce: () => string) {
  if (!dest) {
    process.stdout.write(produce());
    return;
  }
  const fd = openSync(dest, 'wx');
  let complete = false;
  let reserved: BigIntStats | undefined;
  const same = (other: BigIntStats | undefined) =>
    reserved && other && other.dev === reserved.dev && other.ino === reserved.ino;
  try {
    reserved = fstatSync(fd, { bigint: true });
    // SQLite can delete its journal on commit. Check the actual file
    // identity, including sidecars of a database reached through a link.
    const bases = new Set([database]);
    if (existsSync(database)) bases.add(realpathSync(database));
    for (const base of bases)
      for (const suffix of ['', '-journal', '-wal', '-shm'])
        if (same(statSync(base + suffix, { bigint: true, throwIfNoEntry: false })))
          throw new Error(
            'Output must differ from the SQLite database and its journal, WAL and SHM files',
          );
    writeFileSync(fd, produce());
    complete = true;
  } finally {
    closeSync(fd);
    if (!complete && same(lstatSync(dest, { bigint: true, throwIfNoEntry: false })))
      unlinkSync(dest);
  }
}
export type Settings = ReturnType<typeof settings>;
export function initialize(path: string) {
  writeFileSync(
    path,
    JSON.stringify({ schemaVersion: 1, offline: true, exclude: [], format: 'terminal' }, null, 2) +
      '\n',
    { flag: 'wx' },
  );
}
