import { expect, it } from 'vitest';
import { compareApi, review, semantic } from '../dist/v2/index.js';

const before = 'declare class Box { x: number } export { Box };';
const after = 'declare class Box { x: number } export type { Box };';
const types = semantic({ 'app.ts': "import type {Box} from 'lib'; let b: Box;" });
const value = semantic({ 'app.ts': "import {Box} from 'lib'; new Box();" });

// Existing consumers can exhaustively handle the original code union.
function describe(change: ReturnType<typeof compareApi>[number]) {
  const definition = change.before?.[0];
  const text = definition?.shape ?? definition?.parameters.map((p) => p.type).join(', ');
  switch (change.code) {
    case 'REMOVED_EXPORT':
    case 'ADDED_EXPORT':
    case 'OVERLOADS_CHANGED':
    case 'PARAMETERS_CHANGED':
    case 'RETURN_CHANGED':
    case 'GENERICS_CHANGED':
    case 'SHAPE_CHANGED':
      return text;
    default: {
      const unexpected: never = change.code;
      throw new Error('Unsupported legacy code: ' + unexpected);
    }
  }
}

it('keeps existing switch statements, signature fields and review categories usable', () => {
  const changes = compareApi(before, after);
  const items: ReturnType<typeof review> = review('lib', changes, value);
  const categories: ('UNKNOWN' | 'NOT_OBSERVED' | 'POSSIBLE' | 'CONFIRMED_STATIC')[] = items.map(
    (i) => i.quality,
  );
  expect(categories).toEqual(['CONFIRMED_STATIC']);
  expect(changes.map(describe)[0]).toContain('class Box');
  expect(changes).toMatchObject([
    {
      code: 'SHAPE_CHANGED',
      valueChange: { code: 'VALUE_EXPORT_REMOVED', shapeAlsoChanged: false },
    },
  ]);
  expect(items[0]?.action).toBe('REPLACE_OR_REMOVE');
  expect(review('lib', changes, types)[0]).toMatchObject({
    action: 'INFORMATION',
    basis: 'TYPE_ONLY_EVIDENCE',
  });
  const addition = compareApi(after, before);
  expect(addition[0]?.valueChange?.code).toBe('VALUE_EXPORT_ADDED');
  expect(review('lib', addition, value)[0]?.action).toBe('INFORMATION');
});
it('keeps a simultaneous shape change actionable in compact and detailed reviews', () => {
  const edited = after.replace('number', 'string');
  const changes = compareApi(before, edited);
  expect(changes).toMatchObject([
    {
      code: 'SHAPE_CHANGED',
      valueChange: { code: 'VALUE_EXPORT_REMOVED', shapeAlsoChanged: true },
    },
  ]);
  expect(review('lib', changes, types)[0]?.action).toBe('REVIEW_TYPES_AND_CALLERS');
  expect(review('lib', compareApi(before, edited, { valueExports: true }), types)).toMatchObject([
    { code: 'VALUE_EXPORT_REMOVED', action: 'INFORMATION' },
    { code: 'SHAPE_CHANGED', action: 'REVIEW_TYPES_AND_CALLERS' },
  ]);
});
