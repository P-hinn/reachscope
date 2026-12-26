import type { Verdict, Prediction, Outcome } from './contracts.js';
const ratio = (numerator: number, denominator: number) =>
  denominator ? numerator / denominator : null;
export function outcome(expected: Verdict, prediction: Prediction): Outcome {
  const status =
    prediction.actual === expected
      ? 'MATCH'
      : prediction.actual === 'UNKNOWN'
        ? 'ABSTAINED'
        : 'MISMATCH';
  return { ...prediction, status };
}
export function summarize(pairs: readonly { expected: Verdict; actual: Verdict }[]) {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0,
    unknown = 0,
    unresolvable = 0,
    recognizedUnknown = 0,
    negativeAbstentions = 0,
    positiveAbstentions = 0;
  for (const { expected, actual } of pairs) {
    if (actual === 'UNKNOWN') unknown++;
    if (expected === 'UNKNOWN') {
      unresolvable++;
      if (actual === 'UNKNOWN') recognizedUnknown++;
    } else if (expected === 'CALL') {
      if (actual === 'CALL') tp++;
      else {
        fn++;
        if (actual === 'UNKNOWN') positiveAbstentions++;
      }
    } else if (actual === 'CALL') fp++;
    else if (actual === 'NO_CALL') tn++;
    else negativeAbstentions++;
  }
  return {
    total: pairs.length,
    resolvable: pairs.length - unresolvable,
    unresolvable,
    tp,
    fp,
    tn,
    fn,
    unknown,
    positiveAbstentions,
    negativeAbstentions,
    recognizedUnknown,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    unknownRate: ratio(unknown, pairs.length),
    unknownRecognition: ratio(recognizedUnknown, unresolvable),
  };
}
export type Metrics = ReturnType<typeof summarize>;
