import { z } from '@reachscope/shared';
const text = z.string().min(1);
export const methods = ['text', 'ast', 'semantic'] as const;
export type Method = (typeof methods)[number];
export const verdict = z.enum(['CALL', 'NO_CALL', 'UNKNOWN']);
export type Verdict = z.infer<typeof verdict>;
export const caseSchema = z.strictObject({
  id: text,
  description: text,
  difficulty: z.enum(['basic', 'intermediate', 'advanced']),
  constructs: z.array(text).nonempty(),
  limitations: z.array(text).nonempty(),
  expected: verdict,
  files: z.record(text, z.string()),
  target: z.strictObject({ packageName: text, symbol: text }),
});
export type TestCase = z.infer<typeof caseSchema>;
export type Query = Pick<TestCase, 'files' | 'target'>;
export interface Prediction {
  actual: Verdict;
  reason: string;
}
export type Procedure = (query: Query) => Prediction;
export type Status = 'MATCH' | 'MISMATCH' | 'ABSTAINED';
export interface Outcome extends Prediction {
  status: Status;
}
export type Result = Omit<TestCase, 'files'> & { outcomes: Record<Method, Outcome> };

const count = z.int().nonnegative();
const fraction = z.number().min(0).max(1).nullable();
const metricsSchema = z.strictObject({
  total: count,
  resolvable: count,
  unresolvable: count,
  tp: count,
  fp: count,
  tn: count,
  fn: count,
  unknown: count,
  positiveAbstentions: count,
  negativeAbstentions: count,
  recognizedUnknown: count,
  precision: fraction,
  recall: fraction,
  f1: fraction,
  unknownRate: fraction,
  unknownRecognition: fraction,
});
const comparison = z.strictObject({
  text: metricsSchema,
  ast: metricsSchema,
  semantic: metricsSchema,
});
const decision = z.strictObject({
  actual: verdict,
  reason: text,
  status: z.enum(['MATCH', 'MISMATCH', 'ABSTAINED']),
});
export const benchmarkSchema = z.strictObject({
  schemaVersion: z.literal(1),
  corpusVersion: text,
  corpusSha256: z.string().regex(/^[a-f0-9]{64}$/),
  methods: z.array(z.enum(methods)),
  metrics: comparison,
  groups: z.record(text, comparison),
  scriptControl: z.strictObject({
    metrics: metricsSchema,
    cases: z.array(decision.extend({ expected: verdict, id: text })),
  }),
  cases: z.array(
    caseSchema
      .omit({ files: true })
      .extend({ outcomes: z.strictObject({ text: decision, ast: decision, semantic: decision }) }),
  ),
});
export type BenchmarkData = z.infer<typeof benchmarkSchema>;
