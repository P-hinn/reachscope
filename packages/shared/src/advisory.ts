import { z } from 'zod';
import { leafPaths, UNKNOWN } from './common.js';

const text = z.string().min(1);
const missing = z.literal(UNKNOWN);
const date = z.union([z.iso.datetime({ offset: true }), missing]);
const values = <T extends z.ZodType>(item: T) => z.union([z.array(item).min(1), missing]);
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
export const npmName = z.string().regex(/^(?:@[\w.~-]+\/)?[\w.~-]+$/);

export const rangeEvent = z.union([
  z.strictObject({ introduced: text }),
  z.strictObject({ fixed: text }),
  z.strictObject({ last_affected: text }),
  z.strictObject({ limit: text }),
]);
export const affectRange = z.strictObject({
  type: z.enum(['GIT', 'SEMVER', 'ECOSYSTEM']),
  repo: text,
  events: z.array(rangeEvent).min(1),
});
export const affectedBlock = z.strictObject({
  ranges: values(affectRange),
  versions: values(text),
  functions: values(text),
});

const origin = z.strictObject({
  source: text,
  path: text,
  method: z.enum(['COPIED', 'DERIVED', 'MISSING', 'SUPPLIED']),
});
export const advisoryFields = z.strictObject({
  schemaVersion: z.literal(1),
  advisoryId: id,
  osvId: id,
  cveIds: values(z.string().regex(/^CVE-\d{4}-\d{4,}$/)),
  ghsaIds: values(z.string().regex(/^GHSA-[\w]{4}-[\w]{4}-[\w]{4}$/)),
  aliases: values(id),
  packageName: npmName,
  summary: text,
  affected: z.array(affectedBlock).min(1),
  fixedVersions: values(text),
  sources: values(z.strictObject({ type: text, url: text })),
  published: date,
  modified: date,
  withdrawn: date,
  quality: z.enum(['WITH_FUNCTIONS', 'PARTIAL', 'NO_FUNCTIONS', 'UNKNOWN']),
  verification: z.enum(['UNVERIFIED', 'VERIFIED', 'CONFLICT', 'UNKNOWN']),
  license: text,
  attribution: text,
});
export const advisorySchema = advisoryFields
  .extend({
    provenance: z.record(z.string().startsWith('/'), origin),
  })
  .superRefine(({ provenance, ...fields }, ctx) => {
    const required = new Set(leafPaths(fields));
    for (const path of required) {
      if (!Object.hasOwn(provenance, path))
        ctx.addIssue({
          code: 'custom',
          path: ['provenance', path],
          message: 'Missing field provenance',
        });
    }
    for (const path of Object.keys(provenance)) {
      if (!required.has(path))
        ctx.addIssue({
          code: 'custom',
          path: ['provenance', path],
          message: 'Orphan field provenance',
        });
    }
  });
export type Advisory = z.infer<typeof advisorySchema>;
export type AdvisoryFields = z.infer<typeof advisoryFields>;
export type Affected = z.infer<typeof affectedBlock>;
export type RangeEvent = z.infer<typeof rangeEvent>;
export type Origin = z.infer<typeof origin>;
