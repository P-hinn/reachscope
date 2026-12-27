import { writeFileSync } from 'node:fs';
import { advisorySchema, inventorySchema, z } from '../packages/shared/dist/index.js';

for (const [name, contract] of Object.entries({
  advisory: advisorySchema,
  inventory: inventorySchema,
})) {
  const schema = z.toJSONSchema(contract, { target: 'draft-2020-12' });
  writeFileSync(
    new URL(`../data/schemas/${name}.v1.json`, import.meta.url),
    JSON.stringify(schema, null, 2) + '\n',
  );
}
import { semanticSchema } from '../packages/shared/dist/v2/index.js';
writeFileSync(
  new URL('../data/schemas/semantic.v2.json', import.meta.url),
  JSON.stringify(z.toJSONSchema(semanticSchema, { target: 'draft-2020-12' }), null, 2) + '\n',
);
