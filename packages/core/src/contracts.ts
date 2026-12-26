import { advisorySchema, inventorySchema, z, UNKNOWN } from '@reachscope/shared';
export const assessmentSchema = z.strictObject({
  advisory: advisorySchema,
  conflict: z.boolean(),
  declarations: z.array(
    z.strictObject({
      file: z.string(),
      range: z.string(),
      comparison: z.enum(['OVERLAP', 'DISJOINT', 'UNKNOWN']),
    }),
  ),
  functionEvidence: z.union([
    z.literal(UNKNOWN),
    z.array(
      z.strictObject({
        symbol: z.string(),
        block: z.int().nonnegative(),
        state: z.enum(['STATIC_CALL_OBSERVED', 'REFERENCED', 'NOT_OBSERVED', 'UNKNOWN']),
        locations: z.array(
          z.strictObject({
            file: z.string(),
            line: z.int().positive(),
            column: z.int().positive(),
          }),
        ),
      }),
    ),
  ]),
});
export const reportSchema = z.strictObject({
  schemaVersion: z.literal(1),
  inventory: inventorySchema,
  advisories: z.array(assessmentSchema),
  caveat: z.string(),
  database: z.strictObject({
    source: z.enum(['BUNDLED_SAMPLE', 'LOCAL_DATABASE', 'PROVIDED']),
    records: z.int().nonnegative(),
  }),
});
export type Report = z.infer<typeof reportSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
