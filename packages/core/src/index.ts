import {
  staticCaveat,
  UNKNOWN,
  type Advisory,
  type Inventory,
  type Entry,
} from '@reachscope/shared';
import { compareRange } from './ranges.js';
export { compareRange, type Overlap } from './ranges.js';
import {
  analyzeFiles as inspectFiles,
  analyzeProject as inspectProject,
  type FileSet,
  type AnalyzeOptions,
} from '@reachscope/typescript-analyzer';
import { projectVue } from '@reachscope/vue-analyzer';
export type { FileSet, AnalyzeOptions };
function vueOptions(options: AnalyzeOptions): AnalyzeOptions {
  return {
    projectVue: (file, source) => projectVue(file, source, options.extendedExpressions),
    ...options,
  };
}
export function analyzeFiles(files: FileSet, options: AnalyzeOptions = {}) {
  return inspectFiles(files, vueOptions(options));
}
export function analyzeProject(directory: string, options: AnalyzeOptions = {}) {
  return inspectProject(directory, vueOptions(options));
}

import { reportSchema, type Assessment, type Report } from './contracts.js';
export * from './contracts.js';
function packageEvidence(entries: Entry[]) {
  const values = entries.filter((e) => e.kind !== 'type');
  const locations = Map.groupBy(
    values.filter((e) => e.state === 'REFERENCED' || e.state === 'STATIC_CALL_OBSERVED'),
    (e) => e.symbol,
  );
  return {
    declarations: entries.filter((e) => e.state === 'DEPENDENCY_DECLARED'),
    uncertain: values.some((e) => e.state === 'UNKNOWN'),
    locations,
  };
}

function evidence(
  item: Advisory,
  uses: ReturnType<typeof packageEvidence>,
  ambiguous: boolean,
): Assessment['functionEvidence'] {
  const results = item.affected.flatMap((part, block) =>
    part.functions === UNKNOWN
      ? []
      : part.functions.map((symbol) => {
          const exact = uses.locations.get(symbol) ?? [];
          const state = exact.some((e) => e.state === 'STATIC_CALL_OBSERVED')
            ? ('STATIC_CALL_OBSERVED' as const)
            : exact.length
              ? ('REFERENCED' as const)
              : ambiguous || uses.uncertain
                ? UNKNOWN
                : ('NOT_OBSERVED' as const);
          return {
            symbol,
            block,
            state,
            locations: exact.map(({ file, line, column }) => ({ file, line, column })),
          };
        }),
  );
  return results.length ? results : UNKNOWN;
}

/** Keep all package matches and all records whose package attribution is missing. */
export function assess(
  inventory: Inventory,
  records: readonly Advisory[],
  source: Report['database']['source'] = 'PROVIDED',
  totalRecords = records.length,
): Report {
  if (totalRecords < records.length)
    throw new Error('Snapshot total is smaller than the selected record count');
  const grouped = Map.groupBy(inventory.entries, (item) => item.packageName);
  const unresolved =
    inventory.diagnostics.length > 0 ||
    (grouped.get(UNKNOWN)?.some((entry) => entry.state === 'UNKNOWN') ?? false);
  const candidates = records.filter((a) => a.packageName === UNKNOWN || grouped.has(a.packageName));
  const counts = new Map<string, number>();
  const key = (a: Advisory) => a.advisoryId + '\0' + a.packageName;
  for (const candidate of candidates)
    counts.set(key(candidate), (counts.get(key(candidate)) ?? 0) + 1);
  const index = new Map<string, ReturnType<typeof packageEvidence>>();
  const advisories = candidates.map((advisory) => {
    const name = advisory.packageName;
    let uses = index.get(name);
    if (!uses) {
      uses = packageEvidence(grouped.get(name) ?? []);
      index.set(name, uses);
    }
    const conflict = advisory.verification === 'CONFLICT' || (counts.get(key(advisory)) ?? 0) > 1;
    return {
      advisory,
      conflict,
      declarations: uses.declarations.map((e) => ({
        file: e.file,
        range: e.declaredRange ?? UNKNOWN,
        comparison: compareRange(e.declaredRange ?? UNKNOWN, advisory.affected),
      })),
      functionEvidence: evidence(
        advisory,
        uses,
        unresolved || conflict || advisory.packageName === UNKNOWN,
      ),
    };
  });
  return reportSchema.parse({
    schemaVersion: 1,
    inventory,
    advisories,
    caveat: staticCaveat + ' Declared ranges do not establish which version is installed.',
    database: { source, records: totalRecords },
  });
}
