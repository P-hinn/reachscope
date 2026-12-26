import {
  advisorySchema,
  inventorySchema,
  z,
  UNKNOWN,
  type Advisory,
  type Inventory,
  type Entry,
} from '@reachscope/shared';
import { reportSchema, type Assessment } from '@reachscope/core/contracts';
import { benchmarkSchema, type BenchmarkData } from '@reachscope/benchmark/contracts';
import { currentRecords } from '@reachscope/database/snapshot';
import raw from '../.generated/data.json?raw';

const bundled = z
  .object({
    projects: z.array(z.object({ name: z.string(), report: reportSchema })).nonempty(),
    records: z.array(advisorySchema),
    benchmarks: z.array(benchmarkSchema),
    notes: z.array(z.string()),
    profiles: z.object({
      environment: z.object({
        node: z.string(),
        arch: z.string(),
        platform: z.string(),
        cpu: z.string(),
      }),
      repetitions: z.number(),
      medians: z.array(
        z.object({
          method: z.string(),
          elapsedMs: z.number(),
          sampledPeakHeapBytes: z.number(),
          sampledPeakRssBytes: z.number(),
        }),
      ),
    }),
  })
  .parse(JSON.parse(raw));

export interface Workspace {
  name: string;
  type: 'Example' | 'Inventory' | 'Report' | 'Database';
  inventory: Inventory;
  records: Advisory[];
  assessments: Assessment[];
}
export const examples: Workspace[] = bundled.projects.map(({ name, report }) => ({
  name,
  type: 'Example',
  inventory: report.inventory,
  records: bundled.records,
  assessments: report.advisories,
}));
export const studies = bundled.benchmarks;
export const notes = bundled.notes;
export const profiles = bundled.profiles;
const empty = (): Inventory => ({ schemaVersion: 1, files: [], entries: [], diagnostics: [] });
export function decodeFile(name: string, text: string): Workspace | BenchmarkData {
  const input: unknown = JSON.parse(text);
  if (Array.isArray(input) || (input && typeof input === 'object' && 'advisoryId' in input)) {
    const records = currentRecords(
      z.array(advisorySchema).parse(Array.isArray(input) ? input : [input]),
    );
    return { name, type: 'Database', inventory: empty(), records, assessments: [] };
  }
  if (input && typeof input === 'object' && 'corpusSha256' in input)
    return benchmarkSchema.parse(input);
  if (input && typeof input === 'object' && 'inventory' in input) {
    const report = reportSchema.parse(input);
    return {
      name,
      type: 'Report',
      inventory: report.inventory,
      records: report.advisories.map((row) => row.advisory),
      assessments: report.advisories,
    };
  }
  return {
    name,
    type: 'Inventory',
    inventory: inventorySchema.parse(input),
    records: [],
    assessments: [],
  };
}

export const states: Record<Entry['state'], { label: string; color: string }> = {
  STATIC_CALL_OBSERVED: { label: 'Static call', color: 'var(--blue)' },
  REFERENCED: { label: 'Referenced', color: 'var(--purple)' },
  IMPORTED: { label: 'Imported', color: 'var(--mint)' },
  DEPENDENCY_DECLARED: { label: 'Declared', color: 'var(--slate)' },
  NOT_OBSERVED: { label: 'Not observed', color: 'var(--gray)' },
  UNKNOWN: { label: 'Unknown', color: 'var(--amber)' },
};
export const labels: Record<Entry['method'], string> = {
  'typescript-checker': 'TypeScript',
  'vue-script': 'Vue script',
  'vue-template': 'Vue template',
  manifest: 'Manifest',
  coverage: 'Coverage',
};
export const hasFunctions = (item: Advisory) => item.affected.some((b) => b.functions !== UNKNOWN);
export const names = (entries: Entry[]) => [
  ...new Set(entries.map((e) => e.packageName).filter((name) => name !== UNKNOWN)),
];
export const percent = (n: number | null) =>
  n === null ? '—' : (100 * n).toFixed(1).replace(/\.0$/, '') + '%';
export const date = (value: string) =>
  value === UNKNOWN
    ? 'Unknown'
    : new Date(value).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
export const matches = (query: string, ...values: string[]) =>
  values.join(' ').toLowerCase().includes(query.trim().toLowerCase());
export const display = (token: string) =>
  token
    .toLowerCase()
    .split('_')
    .map((word, i) => (i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ');
export const recordNames = (item: Advisory) => [
  item.advisoryId,
  item.packageName,
  item.summary,
  ...(item.aliases === UNKNOWN ? [] : item.aliases),
];
export const position = (entry: Entry) => entry.file + ':' + entry.line + ':' + entry.column;
