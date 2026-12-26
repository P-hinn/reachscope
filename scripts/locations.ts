import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { canonicalJson, compareText, z } from '../packages/shared/dist/index.js';

const groups = ['direct', 'modules', 'values', 'vue'] as const;
const fixtures = z
  .array(
    z.strictObject({
      id: z.string().regex(/^POS-\d{2}$/),
      group: z.enum(groups),
      description: z.string().min(1),
      files: z.record(z.string().min(1), z.string()),
    }),
  )
  .length(24);
interface Site {
  file: string;
  line: number;
  column: number;
  packageName: string;
  symbol: string;
}

// Independent oracle extraction. No TypeScript or Vue position helpers are used.
export function unmark(file: string, marked: string) {
  const expected: Site[] = [];
  let plain = '';
  let previous = 0;
  for (const match of marked.matchAll(/«(ink|paper):([\w.]+)»/g)) {
    plain += marked.slice(previous, match.index);
    previous = match.index + match[0].length;
    const lines = plain.split(/\r\n|[\n\r\u2028\u2029]/);
    if (!match[2] || !marked[previous] || /[«»\s]/u.test(marked[previous] ?? '')) {
      throw new Error('Empty, stacked or detached marker in ' + file);
    }
    expected.push({
      file,
      line: lines.length,
      column: (lines.at(-1)?.length ?? 0) + 1,
      packageName: '@reach-lab/' + match[1],
      symbol: match[2],
    });
  }
  plain += marked.slice(previous);
  if (/[«»]/.test(plain)) throw new Error('Unparsed marker in ' + file);
  return { plain, expected };
}

export function compareSites(expected: Site[], actual: Site[]) {
  const index = (sites: Site[]) => new Map(sites.map((s) => [canonicalJson(s), s]));
  const names = (sites: Site[]) =>
    [...new Set(sites.map((s) => s.packageName + ':' + s.symbol))].sort(compareText);
  const a = index(expected),
    b = index(actual);
  if (a.size !== expected.length || b.size !== actual.length) throw new Error('Duplicate site');
  const missing = expected.filter((s) => !b.has(canonicalJson(s)));
  const extra = actual.filter((s) => !a.has(canonicalJson(s)));
  const exact = missing.length + extra.length === 0;
  const sameExports = canonicalJson(names(expected)) === canonicalJson(names(actual));
  return {
    expected,
    actual,
    missing,
    extra,
    exact,
    sameExports,
    hiddenByPresence: !exact && sameExports,
  };
}

function evaluate(fixture: z.infer<typeof fixtures>[number]) {
  const inputs = Object.entries(fixture.files).map(([file, text]) => ({
    file,
    ...unmark(file, text),
  }));
  const files = Object.fromEntries(inputs.map((row) => [row.file, row.plain]));
  const inventory = analyzeFiles(files);
  const actual = inventory.entries
    .filter(
      (entry) =>
        entry.state === 'STATIC_CALL_OBSERVED' &&
        ['@reach-lab/ink', '@reach-lab/paper'].includes(entry.packageName),
    )
    .map(({ file, line, column, packageName, symbol }) => ({
      file,
      line,
      column,
      packageName,
      symbol,
    }));
  const comparison = compareSites(
    inputs.flatMap((row) => row.expected),
    actual,
  );
  return {
    id: fixture.id,
    group: fixture.group,
    description: fixture.description,
    ...comparison,
    status: comparison.exact ? 'MATCH' : 'MISMATCH',
    unknown: inventory.entries.filter((e) => e.state === 'UNKNOWN'),
    diagnostics: inventory.diagnostics,
  };
}
function aggregate(rows: ReturnType<typeof evaluate>[]) {
  const sum = (fn: (row: ReturnType<typeof evaluate>) => number) =>
    rows.reduce((total, row) => total + fn(row), 0);
  const tp = sum((row) => row.expected.length - row.missing.length);
  const fp = sum((row) => row.extra.length);
  const fn = sum((row) => row.missing.length);
  const ratio = (x: number, y: number) => (y ? x / y : null);
  return {
    projects: rows.length,
    expectedSites: tp + fn,
    observedSites: tp + fp,
    tp,
    fp,
    fn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    exactProjects: sum((row) => Number(row.exact)),
    matchingExports: sum((row) => Number(row.sameExports)),
    hiddenByPresence: sum((row) => Number(row.hiddenByPresence)),
    unknownEntries: sum((row) => row.unknown.length),
    diagnostics: sum((row) => row.diagnostics.length),
  };
}
function sourceDigest() {
  const hash = createHash('sha256');
  for (const name of ['core', 'shared', 'typescript-analyzer', 'vue-analyzer']) {
    const dir = new URL('../packages/' + name + '/src/', import.meta.url);
    for (const file of readdirSync(dir)
      .filter((path) => path.endsWith('.ts'))
      .sort(compareText))
      hash
        .update(name + '/' + file + '\0')
        .update(readFileSync(new URL(file, dir)))
        .update('\0');
  }
  return hash.digest('hex');
}
export function locationExperiment() {
  const raw = readFileSync(new URL('../research/benchmarks/locations-v1.json', import.meta.url));
  const cases = fixtures.parse(JSON.parse(raw.toString('utf8')));
  if (
    new Set(cases.map((item) => item.id)).size !== cases.length ||
    groups.some((group) => cases.filter((item) => item.group === group).length !== 6)
  )
    throw new Error('Unexpected location suite composition');
  const rows = cases.map(evaluate);
  return {
    schemaVersion: 1,
    corpusVersion: 'locations-v1',
    corpusSha256: createHash('sha256').update(raw).digest('hex'),
    analyzerSourcesSha256: sourceDigest(),
    method: 'semantic',
    metrics: aggregate(rows),
    groups: Object.fromEntries(
      groups.map((group) => [group, aggregate(rows.filter((row) => row.group === group))]),
    ),
    cases: rows,
  };
}
