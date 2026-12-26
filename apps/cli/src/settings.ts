import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
  const output = (text: string) => {
    if (flags.output) writeFileSync(flags.output, text, { flag: 'wx' });
    else process.stdout.write(text);
  };
  const emit = (data: unknown) => {
    if (format === 'html' && data && typeof data === 'object' && !Array.isArray(data))
      output(renderSummary({ ...data }));
    else if (format === 'json' || !data || typeof data !== 'object' || Array.isArray(data))
      output(JSON.stringify(data, null, 2) + '\n');
    else
      output(
        Object.entries(data)
          .map(([name, value]) => clean(name.padEnd(24) + String(value)))
          .join('\n') + '\n',
      );
  };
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
  };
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
