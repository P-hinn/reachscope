import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { importOsv } from '../packages/advisory-importer/dist/index.js';
import { canonicalJson } from '../packages/shared/dist/index.js';

const dir = new URL('../data/fixtures/osv/', import.meta.url);
const records = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .flatMap((name) => {
    const id = name.slice(0, -5);
    const input: unknown = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
    if (!input || typeof input !== 'object' || !('id' in input) || input.id !== id)
      throw new Error('Unexpected seed ID');
    return importOsv(input, {
      source: 'https://api.osv.dev/v1/vulns/' + id,
      license: 'CC-BY-4.0',
      attribution:
        'GitHub Advisory Database contributors via OSV.dev. Normalized by ReachScope. https://github.com/github/advisory-database · https://creativecommons.org/licenses/by/4.0/',
    });
  });
writeFileSync(
  new URL('../data/advisories/v1.json', import.meta.url),
  JSON.stringify(JSON.parse(canonicalJson(records)), null, 2) + '\n',
);
console.log(`Built ${records.length} advisory/package records`);
