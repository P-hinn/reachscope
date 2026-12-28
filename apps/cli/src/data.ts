import { existsSync, mkdirSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AdvisoryDatabase, buildDatabase } from '@reachscope/database';
import { fetchOsv, importRecords, type SourceInfo } from '@reachscope/advisory-importer';
import { compareText } from '@reachscope/shared';
import { readJson, type Settings } from './settings.js';

export function sample() {
  return importRecords(JSON.parse(readFileSync(new URL('./sample.json', import.meta.url), 'utf8')));
}
export function openRead(settings: Settings) {
  if (existsSync(settings.database) || settings.explicit)
    return new AdvisoryDatabase(settings.database, { readOnly: true });
  const db = new AdvisoryDatabase();
  db.import(sample());
  return db;
}
export function localRecords(input: string, info: SourceInfo = {}) {
  const files = lstatSync(input).isDirectory()
    ? readdirSync(input, { withFileTypes: true })
        .filter((d) => d.isFile() && d.name.endsWith('.json'))
        .map((d) => join(input, d.name))
        .sort(compareText)
    : [input];
  if (!files.length) throw new Error('Expected at least one JSON file');
  const records = files.flatMap((file) => importRecords(readJson(file), info));
  if (!records.length) throw new Error('Input contains no npm or unassigned advisory records');
  return records;
}
interface Update extends SourceInfo {
  osv?: string;
}
export async function update(
  settings: Settings,
  input: string | undefined,
  options: Update,
  build = false,
) {
  if (input && options.osv) throw new Error('Choose a local file or an OSV ID');
  if (options.osv && settings.offline) throw new Error('Offline mode blocks remote OSV requests');
  settings.progress('Validating advisory records');
  const records = options.osv
    ? await fetchOsv(options.osv, options)
    : input
      ? localRecords(input, options)
      : sample();
  if (!records.length) throw new Error('Input contains no npm or unassigned advisory records');
  mkdirSync(dirname(settings.database), { recursive: true });
  settings.emitUpdate(() => {
    if (build) return buildDatabase(settings.database, records);
    using db = new AdvisoryDatabase(settings.database);
    return db.importWithStats(records);
  });
}
