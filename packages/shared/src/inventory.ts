import { z } from 'zod';

const text = z.string().min(1);
const location = z.strictObject({
  file: text,
  line: z.int().positive(),
  column: z.int().positive(),
});

export const evidenceState = z.enum([
  'DEPENDENCY_DECLARED',
  'IMPORTED',
  'REFERENCED',
  'STATIC_CALL_OBSERVED',
  'NOT_OBSERVED',
  'UNKNOWN',
]);
export const entrySchema = location.extend({
  packageName: text,
  symbol: text,
  state: evidenceState,
  kind: z.enum([
    'declaration',
    'import',
    're-export',
    'type',
    'reference',
    'call',
    'construct',
    'component',
    'dynamic',
    'absence',
  ]),
  method: z.enum(['manifest', 'typescript-checker', 'vue-script', 'vue-template', 'coverage']),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']),
  reason: text,
  limitations: z.array(text),
  specifier: text.optional(),
  declaredRange: text.optional(),
});
export const diagnosticSchema = location.extend({ code: text, message: text });
export const inventorySchema = z.strictObject({
  schemaVersion: z.literal(1),
  files: z.array(text),
  entries: z.array(entrySchema),
  diagnostics: z.array(diagnosticSchema),
});
export type Location = z.infer<typeof location>;
export type Diagnostic = z.infer<typeof diagnosticSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type EvidenceState = z.infer<typeof evidenceState>;
export type Inventory = z.infer<typeof inventorySchema>;

export const staticCaveat =
  'Static observations do not prove execution. Missing evidence does not establish safety.';
