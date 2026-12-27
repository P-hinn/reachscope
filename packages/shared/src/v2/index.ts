import { z } from 'zod';
import { diagnosticSchema, entrySchema } from '../inventory.js';
export const qualitySchema = z.enum([
  'CONFIRMED_STATIC',
  'PROBABLE',
  'POSSIBLE',
  'UNKNOWN',
  'NOT_OBSERVED',
]);
export const siteSchema = entrySchema
  .pick({
    file: true,
    line: true,
    column: true,
    packageName: true,
    symbol: true,
    kind: true,
    state: true,
    specifier: true,
    reason: true,
  })
  .extend({
    adapter: z.enum(['typescript', 'javascript', 'react', 'vue', 'nuxt', 'svelte', 'manifest']),
    quality: qualitySchema,
    code: z.string().min(1),
  });
export const semanticSchema = z.strictObject({
  schemaVersion: z.literal(2),
  sites: z.array(siteSchema),
  diagnostics: z.array(diagnosticSchema),
});
export type Site = z.infer<typeof siteSchema>;
export type Analysis = z.infer<typeof semanticSchema>;
