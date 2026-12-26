import {
  advisorySchema,
  leafPaths,
  rangeEvent,
  z,
  UNKNOWN,
  type Advisory,
  type AdvisoryFields,
  type Affected,
  type Origin,
} from '@reachscope/shared';

const text = z.string().min(1);
const time = z.iso.datetime({ offset: true }).nullish();
const extension = z.object({ functions: z.unknown() }).partial().nullish();
const block = z.object({
  package: z.object({ ecosystem: text.nullish(), name: text.nullish() }).nullish(),
  ranges: z
    .array(
      z.object({
        type: z.enum(['GIT', 'SEMVER', 'ECOSYSTEM']),
        repo: text.nullish(),
        events: z
          .array(rangeEvent)
          .min(1)
          .refine(
            (items) => items.some((item) => 'introduced' in item),
            'Missing introduced event',
          ),
      }),
    )
    .nullish(),
  versions: z.array(text).nullish(),
  ecosystem_specific: extension,
  database_specific: extension,
});
const osv = z.object({
  id: text,
  modified: time,
  published: time,
  withdrawn: time,
  summary: text.nullish(),
  aliases: z.array(text).nullish(),
  affected: z.array(block).nullish(),
  references: z.array(z.object({ type: text, url: text })).nullish(),
});

export interface SourceInfo {
  source?: string;
  license?: string;
  attribution?: string;
}

type Osv = z.infer<typeof osv>;
type Part = { index: number; value: z.infer<typeof block> };

class Provenance {
  readonly fields: Record<string, Origin> = {};
  readonly source: string;
  constructor(source: string) {
    this.source = source;
  }
  set(key: string, value: unknown, path: string, method: Origin['method'] = 'COPIED') {
    for (const suffix of leafPaths(value)) {
      this.fields[key + suffix] = {
        source: this.source,
        path: path + suffix,
        method: value === UNKNOWN ? 'MISSING' : method,
      };
    }
  }
}

function normalize(record: Osv, packageName: string, parts: Part[], info: SourceInfo): Advisory {
  const trace = new Provenance(info.source ?? 'osv:' + record.id);
  const fixed = new Map<string, string>();
  let conflict = false;
  const affected: Affected[] = parts.map(({ index, value }, i) => {
    const from = `/affected/${index}`;
    const to = `/affected/${i}`;
    const ranges = value.ranges?.map((range, j) => {
      const prefix = `/ranges/${j}`;
      const normalized = { type: range.type, repo: range.repo ?? UNKNOWN, events: range.events };
      trace.set(to + prefix, normalized, from + prefix);
      if (!range.repo) trace.set(to + prefix + '/repo', UNKNOWN, from + prefix + '/repo');
      if (range.type !== 'GIT') {
        range.events.forEach((event, k) => {
          if ('fixed' in event) fixed.set(event.fixed, from + prefix + `/events/${k}/fixed`);
        });
      }
      return normalized;
    });
    if (!ranges?.length) trace.set(to + '/ranges', UNKNOWN, from + '/ranges');
    const versions = value.versions?.length ? value.versions : UNKNOWN;
    trace.set(to + '/versions', versions, from + '/versions');
    // Extensions are producer-defined. Accept explicit arrays of strings only.
    const lists: string[][] = [];
    const functions = new Map<string, string>();
    for (const key of ['ecosystem_specific', 'database_specific'] as const) {
      const parsed = z.array(text).nonempty().safeParse(value[key]?.functions);
      if (!parsed.success) continue;
      lists.push(parsed.data);
      parsed.data.forEach((name, j) => {
        if (!functions.has(name)) functions.set(name, from + `/${key}/functions/${j}`);
      });
    }
    if (lists.some((list) => new Set(list).size !== functions.size)) conflict = true;
    const names = [...functions.keys()];
    if (!names.length) trace.set(to + '/functions', UNKNOWN, from);
    [...functions].forEach(([name, path], j) => trace.set(to + `/functions/${j}`, name, path));
    return {
      ranges: ranges?.length ? ranges : UNKNOWN,
      versions,
      functions: names.length ? names : UNKNOWN,
    };
  });
  const ids = [record.id, ...(record.aliases ?? [])];
  const identifiers = (pattern: RegExp, label: string) => {
    const found = [...new Set(ids.filter((id) => pattern.test(id)))];
    if (!found.length) trace.set('/' + label, UNKNOWN, '/aliases');
    found.forEach((id, i) => {
      const original = ids.indexOf(id);
      trace.set(`/${label}/${i}`, id, original ? `/aliases/${original - 1}` : '/id');
    });
    return found.length ? found : UNKNOWN;
  };
  const complete = affected.filter((a) => a.functions !== UNKNOWN).length;
  const normalized: AdvisoryFields = {
    schemaVersion: 1,
    advisoryId: record.id,
    osvId: record.id,
    cveIds: identifiers(/^CVE-\d{4}-\d{4,}$/, 'cveIds'),
    ghsaIds: identifiers(/^GHSA-[\w]{4}-[\w]{4}-[\w]{4}$/, 'ghsaIds'),
    aliases: record.aliases?.length ? record.aliases : UNKNOWN,
    packageName,
    summary: record.summary ?? UNKNOWN,
    affected,
    fixedVersions: fixed.size ? [...fixed.keys()] : UNKNOWN,
    sources: record.references?.length ? record.references : UNKNOWN,
    published: record.published ?? UNKNOWN,
    modified: record.modified ?? UNKNOWN,
    withdrawn: record.withdrawn ?? UNKNOWN,
    quality: !complete
      ? 'NO_FUNCTIONS'
      : complete === affected.length
        ? 'WITH_FUNCTIONS'
        : 'PARTIAL',
    verification: conflict ? 'CONFLICT' : 'UNVERIFIED',
    license: info.license ?? UNKNOWN,
    attribution: info.attribution ?? UNKNOWN,
  };
  for (const key of ['published', 'modified', 'withdrawn', 'aliases', 'summary'] as const)
    trace.set('/' + key, normalized[key], '/' + key);
  for (const key of ['license', 'attribution'] as const)
    trace.set('/' + key, normalized[key], 'input/' + key, 'SUPPLIED');
  for (const key of ['quality', 'verification', 'schemaVersion'] as const)
    trace.set('/' + key, normalized[key], 'reachscope/v1/' + key, 'DERIVED');
  trace.set('/advisoryId', record.id, '/id');
  trace.set('/osvId', record.id, '/id');
  trace.set('/sources', normalized.sources, '/references');
  const first = parts[0];
  const missingEcosystem = first?.value.package?.name && !first.value.package.ecosystem;
  trace.set(
    '/packageName',
    packageName,
    `/affected/${first?.index ?? 0}/package/${missingEcosystem ? 'ecosystem' : 'name'}`,
  );
  if (!fixed.size) trace.set('/fixedVersions', UNKNOWN, '/affected');
  [...fixed].forEach(([version, path], i) => trace.set(`/fixedVersions/${i}`, version, path));
  return advisorySchema.parse({ ...normalized, provenance: trace.fields });
}

/** One record per (OSV ID, npm package). Preserve the source's affected-block boundaries. */
export function importOsv(input: unknown, info: SourceInfo = {}): Advisory[] {
  const source = osv.parse(input);
  const groups = new Map<string, Part[]>();
  const entries = source.affected?.length ? source.affected : [{}];
  entries.forEach((value, index) => {
    const ecosystem = value.package?.ecosystem;
    if (ecosystem && ecosystem !== 'npm') return;
    const name = ecosystem === 'npm' ? (value.package?.name ?? UNKNOWN) : UNKNOWN;
    const group = groups.get(name) ?? [];
    group.push({ index, value });
    groups.set(name, group);
  });
  return [...groups].map(([name, parts]) => normalize(source, name, parts, info));
}
