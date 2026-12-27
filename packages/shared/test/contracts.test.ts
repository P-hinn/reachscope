import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import formats from 'ajv-formats';
import { advisorySchema, canonicalJson, inventorySchema, leafPaths, z } from '../src/index.js';

describe('public contracts', () => {
  for (const [name, schema] of Object.entries({
    advisory: advisorySchema,
    inventory: inventorySchema,
  })) {
    it(`keeps the ${name} schema in sync and checks its JSON dialect`, () => {
      const stored: unknown = JSON.parse(
        readFileSync(new URL(`../../../data/schemas/${name}.v1.json`, import.meta.url), 'utf8'),
      );
      expect(stored).toEqual(z.toJSONSchema(schema, { target: 'draft-2020-12' }));
      const ajv = new Ajv2020({ strict: false });
      formats.default(ajv);
      const validate = ajv.compile(z.record(z.string(), z.unknown()).parse(stored));
      expect(validate({ schemaVersion: 2 })).toBe(false);
      if (name === 'inventory')
        expect(validate({ schemaVersion: 1, files: [], entries: [], diagnostics: [] })).toBe(true);
    });
  }
  it('sorts keys without changing ordered events or prototype-named keys', () => {
    expect(canonicalJson(JSON.parse('{"z":[2,1],"__proto__":1,"a":{"b":0,"a":2}}'))).toBe(
      '{"__proto__":1,"a":{"a":2,"b":0},"z":[2,1]}',
    );
  });
  it('enumerates exact JSON pointers', () => {
    expect(leafPaths({ 'a/~': ['a', null], empty: [] })).toEqual([
      '/a~1~0/0',
      '/a~1~0/1',
      '/empty',
    ]);
  });
  it('rejects incomplete data and zero-based public locations', () => {
    expect(advisorySchema.safeParse({ advisoryId: 'example' }).success).toBe(false);
    expect(
      inventorySchema.safeParse({
        schemaVersion: 1,
        files: [],
        entries: [],
        diagnostics: [{ code: 'X', message: 'test', file: 'a', line: 0, column: 1 }],
      }).success,
    ).toBe(false);
  });
});

it('keeps the separate semantic v2 contract reproducible', async () => {
  const { semanticSchema } = await import('../src/v2/index.js');
  const stored = JSON.parse(
    readFileSync(new URL('../../../data/schemas/semantic.v2.json', import.meta.url), 'utf8'),
  );
  expect(stored).toEqual(z.toJSONSchema(semanticSchema, { target: 'draft-2020-12' }));
  expect(
    semanticSchema.safeParse({ schemaVersion: 2, sites: [{ code: 'unverified' }], diagnostics: [] })
      .success,
  ).toBe(false);
});
